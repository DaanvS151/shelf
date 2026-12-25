/** Clothes of long ago and far away: armour, a toga, a kimono, the robe of a king. As in clothes.ts. */
import { armLimb, beyond, legLimb, limb, type Arm, type Body, type Leg, type Point } from './body';
import { bodice, footAt, jacket, shade, trunk, type Outfit } from './clothes';
import { dim, lit, shady, type Joint, type Knot, type Paper, type Pen, type Shape } from './shape';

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
    bodice(p, b, 'main', waist(b), 0, null);
    p.at({ wide: b.her ? 0.78 : 1 }, (q) => {
      q.add('second', `-4,60! 26,60! 26,${b.her ? 118 : 140}! -8,${b.her ? 118 : 140}!`);
      q.add('light', '-22,-12! 0,2 20,-12! 48,4 66,30 70,78! 44,94 10,96 -30,92!');
      tips(q, [44, 34], [26, 60], [52, 68], [12, 32]);
    });
  },
  skirt: { long: 0.985, flare: [36, 66] },
  over: (p, b, edge) => {
    p.add('second', strip(edge, [0, 1], [0.44, 0.74], 0.03)).add('light', strip(edge, [0, 1], [0.37, 0.45], 0.02), strip(edge, [0, 1], [0.735, 0.81], 0.02), strip(edge, [0.93, 1], [0.01, 0.4]), strip(edge, [0.93, 1], [0.78, 0.99]));
    tips(p, ...[0.34, 0.54, 0.74, 0.9].flatMap((t) => [edge(t, 0.405), edge(t, 0.775)]));
    p.at(b.chest, (q) => { const w = b.her ? 28 : 50; const y = b.her ? 112 : 134; q.add(GOLD, `${-w},${y}! 0,${y + 7} ${w},${y}! ${w + 1},${y + 12}! 0,${y + 19} ${-w - 1},${y + 12}!`); });
  },
  plate: (p, b, _, near) => { if (near) p.at({ ...b.chest, wide: (b.chest.wide ?? 1) * (b.her ? 0.8 : 1) }, (q) => { q.add('light', '-24,-16! -4,2 8,20! 6,60 0,94! -36,104 -70,104 -92,92! -92,48 -66,12'); tips(q, [-40, 26], [-66, 50], [-20, 58], [-46, 80], [-76, 82], [-12, 26]); }); },
  sleeve: { wide: [38, 42, 46], cuff: 'light', edge: 'second' },
};

const BONE: Paper = '#eee3c6';
const COPPER: Paper = '#b9703f';
const LACE: Paper = '#d9cfbb';
/** A bone from there to there, with a knob on both ends. */
const bone = ([ax, ay]: Point, [bx, by]: Point, wide: number): Knot[] => {
  const at = (t: number, w: number): Joint => [ax + (bx - ax) * t, ay + (by - ay) * t, w * wide];
  return limb([at(0, 1.7), at(0.12, 1.25), at(0.24, 0.8), at(0.76, 0.8), at(0.88, 1.25), at(1, 1.7)]);
};
/** The spot between the two legs, for a tail that both are in. */
const both = ([a, b]: [Leg, Leg]): Leg => { const m = (p: Point, q: Point): Point => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]; return { hip: m(a.hip, b.hip), knee: m(a.knee, b.knee), ankle: m(a.ankle, b.ankle), bend: [(a.bend[0] + b.bend[0]) / 2, (a.bend[1] + b.bend[1]) / 2] }; };
/** The fin at the end of the tail of a fish: 0,0 is where it begins, and it goes down. */
const fin = (p: Pen) => void p.add('second', '-9,-14! -16,10 -40,40 -78,60! -48,72 -18,62 0,46! 18,62 46,72 78,58! 42,40 16,10 9,-14!').line('main', '-5,4,2 -20,36,4 -50,58,2', '5,4,2 20,36,4 50,57,2', '0,6,2 0,36,3');

/** Steel round the arms and the legs. */
const PLATED = {
  legs: 'trousers', legOf: STEEL, shoeOf: STEEL, gloves: STEEL,
  skirt: { long: 0.33, flare: [26, 38] },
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
} satisfies Partial<Outfit>;

export const COSTUMES = {
  /** A jester: every half of him in the other colour. */
  motley: {
    legs: 'trousers', legOf: 'other', farLegOf: 'main',
    chest: (p, b) => {
      const half = trunk(b.her, waist(b));
      p.add('main', half);
      p.add('other', half.filter(({ x }) => x >= 0).map((k) => (k.x < 1 ? { ...k, corner: true } : k)).concat({ x: 0, y: 1, corner: true }));
      p.add(dim('other'), shade(b.her, waist(b)));
      p.at({ wide: b.her ? 0.7 : 1 }, (q) => q.add('other', '-26,52! -14,72! -26,92! -38,72!', '-26,96! -14,116! -26,136! -38,116!').add('main', '28,52! 40,72! 28,92! 16,72!', '28,96! 40,116! 28,136! 16,116!'));
    },
    skirt: { long: 0.24, flare: [24, 34], folds: false },
    over: (p, b, edge) => {
      p.add('other', strip(edge, [0, 1], [0.5, 1])).add(dim('other'), strip(edge, [0, 1], [0.82, 1]));
      // The hem in points, with a bell on each.
      const many = 5;
      const tips = Array.from({ length: many }, (_, n): [Point, Point, Point] => {
        const [a, c, up] = [edge(1, n / many), edge(1, (n + 1) / many), edge(0.8, (n + 0.5) / many)];
        const m: Point = [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2];
        const far = Math.hypot(m[0] - up[0], m[1] - up[1]) || 1;
        return [a, [m[0] + ((m[0] - up[0]) / far) * 30, m[1] + ((m[1] - up[1]) / far) * 30], c];
      });
      tips.forEach(([a, m, c], n) => p.add(n % 2 ? 'other' : 'main', [a, m, c].map(([x, y]) => ({ x, y, corner: true }))));
      p.dots(GOLD, 6, ...tips.map(([, m]) => m));
      p.at(b.chest, (q) => q.at({ wide: b.her ? 0.8 : 1 }, (r) => { const y = waist(b); r.add('dark', `-51,${y - 5}! 0,${y + 2} 51,${y - 5}! 52,${y + 5}! 0,${y + 12} -52,${y + 5}!`); }));
    },
    // The collar lies over the shoulders.
    plate: (p, b, _, near) => { if (near) p.at({ ...b.chest, wide: (b.chest.wide ?? 1) * (b.her ? 0.8 : 1) }, (q) => q.add('main', '-22,-12! -44,0 -84,34! -50,34 -46,64! -24,40 -8,70! 0,40!').add('other', '20,-12! 40,0 66,30! 42,34 38,62! 18,40 -8,70! -6,30 -8,0').dots(GOLD, 6.5, [-84, 36], [-46, 66], [-8, 72], [38, 64], [66, 32])); },
    sleeve: { of: 'other', far: 'main', edge: 'third', cuff: GOLD, wide: [37, 34, 27] },
    foot: (p, n) => p.add(n ? 'other' : 'main', '-14,-16! -16,2 -15,15! 0,14 16,14 42,15 62,8 70,-10 58,-26! 58,-10 46,-4 24,-6 13,-16!').dots(GOLD, 6, [57, -29]),
  },
  /** Of canvas and rubber, with a collar of copper, lead on the chest and lead under the shoes. */
  'diving suit': {
    legs: 'boots', legOf: 'main', sockOf: 'main', boot: 0.8, bulk: 1.34, gloves: '#4a3427',
    chest: (p, b) => {
      bodice(p, { ...b, her: false }, 'main', b.bent ? 203 : 214, 7, null);
      p.add(COPPER, '-34,-16! 0,-6 32,-18! 58,2 64,34 50,50! 0,62 -52,50! -66,34 -60,4').line('#8b4f2b', '-54,42,5 0,53,5 54,42,5').dots(GOLD, 5, [-44, 26], [-18, 36], [14, 37], [44, 26]);
      p.line('dark', '-16,58,5 -12,78,5', '30,58,5 26,78,5').add('#6f757c', '-20,78! 34,78! 36,100 24,122 7,130 -10,122 -22,100');
      p.add('#4a3427', '-55,150! 0,158 55,150! 56,166! 0,174 -56,166!').add(GOLD, '-8,152! 14,152! 14,174! -8,174!');
    },
    sleeve: { wide: [50, 46, 38], cuff: '#4a3427', edge: 'second' },
    foot: (p) => p.add('#6f757c', '-24,8! 52,8! 56,16! -26,16!').add('#6b4429', '-22,-34! -24,-6 -22,9! 50,9! 50,-6 38,-14 22,-18 20,-34!').add(COPPER, '28,-17! 40,-13 51,-5 52,9! 26,9!').line(GOLD, '-20,-22,5 20,-22,5', '-21,-6,5 24,-8,5'),
  },
  /** Over a suit: open in front, with sleeves that hang down. */
  'academic gown': {
    legs: 'trousers', legOf: 'dark',
    chest: (p, b) => {
      p.add('light', '-20,-2! -10,-6 16,-4! 24,26 18,80 8,122! -6,70 -20,24').add('#8e2436', '1,10! 11,10! 14,20! 16,80 7,104! -1,80 4,19!');
      jacket(p, b, 'main', 158, 128, 3);
      // The hood, with its lining of silk.
      p.add(GOLD, '-22,-12! -40,0 -34,34 4,112! 10,86 -10,40 -14,6', '19,-13! 38,0 34,32 10,112! 6,86 14,44 13,6').add('light', '-20,-14! -32,-2 -26,30 5,92! 6,76 -8,36 -12,4', '17,-15! 30,-2 27,28 9,92! 8,76 11,40 11,4');
    },
    skirt: { long: 0.74, flare: [34, 52], slit: true },
    // The sleeve is a sack that hangs from the elbow.
    plate: (p, b, { elbow: [x, y], shoulder: [u, v] }, near) => {
      const r = (-(b.pose.rot ?? 0) * Math.PI) / 180;
      const down = (dx: number, dy: number): Knot => ({ x: x + (dx * Math.cos(r) - dy * Math.sin(r)) * b.build.thick, y: y + (dx * Math.sin(r) + dy * Math.cos(r)) * b.build.thick });
      const at = (t: number, dx: number): Knot => ({ x: x + (u - x) * t + dx * b.build.thick, y: y + (v - y) * t });
      const bag: Knot[] = [at(0.9, -20), at(0.4, -28), down(-34, 20), down(-40, 78), { ...down(-34, 118), corner: true }, down(-6, 108), { ...down(18, 86), corner: true }, down(24, 34), at(0.1, 24), at(0.9, 18)];
      if (near) p.at({ x: 5, y: 2 }, (q) => q.add(dim('main', true), bag));
      p.add(near ? 'main' : dim('main'), bag);
    },
    sleeve: { of: 'dark', cuff: 'light', edge: 'second' },
  },
  /** White, with lace, and a train. Hers is his in the old days as well: nobody else wears it. */
  'wedding dress': {
    waisted: true, legs: 'bare', legOf: 'light', shoeOf: 'light', brings: ['bridal veil'],
    chest: (p, b) => {
      bodice(p, b, 'light', 124, 0, null); p.add('skin', '-13,-8! 13,-9! 24,10 12,30 2,34! -10,28 -22,10');
      p.line(LACE, '-24,8,5 -12,31,5 2,38,5 14,32,5 26,7,5').dots(LACE, 3.4, ...[52, 66, 80, 94, 108].map((y): Point => [4, y])).fold(LACE, '-20,54,1 -13,90,4 -9,120,1', '26,52,1 19,88,4 14,118,1');
      p.add(LACE, '-29,111! 0,118 29,111! 30,122! 0,129 -30,122!');
    },
    skirt: { long: 0.995, flare: [34, 124], of: 'light' },
    over: (p, _, edge) => {
      // A garland all along the hem, and a scalloped edge.
      const many = 9;
      p.add(LACE, ...Array.from({ length: many }, (_, n): Knot[] => { const at = (t: number, a: number, corner = false): Knot => { const [x, y] = edge(t, a); return { x, y, corner }; }; const [a, m, c] = [n / many, (n + 0.5) / many, (n + 1) / many]; return [at(0.99, a, true), at(0.9, a + 0.01, true), at(0.86, m), at(0.9, c - 0.01, true), at(0.99, c, true)]; }));
      p.dots('light', 5, ...Array.from({ length: many }, (_, n): Point => edge(0.925, (n + 0.5) / many)));
    },
    sleeve: { of: 'light', wide: [44, 30, 21], cuff: LACE, edge: LACE },
  },
  /** An open shirt, a waistcoat, short wide breeches and striped stockings. */
  'pirate’s clothes': {
    legs: 'breeches', legOf: 'dark', sockOf: 'light',
    legAs: (p, b, n) => {
      const [it, k] = [b.legs[n], b.build.thick];
      p.add('light', limb(legLimb(it, [44 * k, 34 * k, 25 * k], 1, 0.5), 'both')).add('main', ...[0.66, 0.75, 0.84, 0.93].map((t) => limb(legLimb(it, [45 * k, 35 * k, 26 * k], t + 0.045, t), 'both')));
      footAt(p, it, 0.94 * (b.build.head > 1.2 ? 1.12 : b.her ? 0.9 : 1), (q) => q.add('dark', '-13,-14! -15,2 -15,15! 0,14 14,14 40,15! 45,10 36,2 20,-4 12,-14!'));
      const cloth = limb(legLimb(it, [58 * k, 66 * k, 58 * k], 0.57), 'both');
      p.add(n ? '#6b5138' : '#8b6c4a', cloth);
      if (!n) { const [x, y] = it.knee; p.at({ x, y, rot: -it.bend[0] }, (q) => q.fold('#6b5138', `${10 * k},-70,2 ${12 * k},-34,5 ${10 * k},2,2`, `${-10 * k},-60,2 ${-12 * k},-26,5 ${-10 * k},4,2`)); }
      p.add('main', limb(legLimb(it, [52 * k, 52 * k, 44 * k], 0.6, 0.555), 'both'));
    },
    chest: (p, b) => {
      const w = b.her ? 0.72 : 1;
      p.add('light', trunk(b.her, 200)).add('light-', shade(b.her, 200)).at({ wide: w }, (q) => q.add('skin', '-15,-5! 5,62! 17,-6! 6,0 -6,0'));
      jacket(p, b, 'main', b.bent ? 190 : 176, 100, -3);
      p.add('light', '-19,-8! -40,2 -44,30! -26,26 -8,40! -12,18', '17,-9! 40,0 42,28! 28,26 14,40! 14,16');
      p.at({ wide: b.her ? 0.62 : 1 }, (q) => q.add('dark', '-51,138! 0,146 51,138! 53,158! 0,166 -53,158!').open(GOLD, '-8,139! 18,139! 18,166! -8,166!', '-2,145! 12,145! 12,160! -2,160!'));
    },
    sleeve: { of: 'light', wide: [40, 46, 44], cuff: 'light', edge: 'second' },
  },
  /** Nothing but bones, on dark paper. */
  bones: {
    legs: 'bare', barefoot: true, back: '#2b2834',
    chest: (p, b) => {
      const w = b.her ? 0.84 : 1;
      p.at({ wide: w }, (q) => {
        q.line(BONE, ...Array.from({ length: 12 }, (_, n) => `-6,${4 + n * 15.4},15 5,${5 + n * 15.4},15`));
        // The ribs go round from the spine to the breastbone.
        for (let n = 0; n < 6; n++) { const y = 24 + n * 16; const out = [38, 45, 48, 48, 44, 38][n]; q.line(BONE, `4,${y},5 ${out},${y + 1},8 ${out * 0.86},${y + 15},6 12,${y + 21 - n},4`, `-4,${y},5 ${-out},${y + 1},8 ${-out * 0.9},${y + 15},6 -10,${y + 22 - n},4`); }
        q.add(BONE, '4,24! 14,24! 14,100 9,118! 4,100').line(BONE, '4,12,6 28,6,7 50,22,8', '-4,12,6 -28,6,7 -48,20,8');
        q.open(BONE, '0,166! 22,158 48,154 54,172 42,196 24,214 6,218! 0,208 -6,218! -24,214 -42,196 -54,172 -48,154 -22,158', '18,194 27,190 28,200 19,206', '-18,194 -27,190 -28,200 -19,206');
      });
    },
    armAs: (p, b, { shoulder, elbow, wrist, bend }) => void p.add(BONE, bone(shoulder, elbow, 11 * b.build.thick), bone(beyond(elbow, bend[1], 4), beyond(wrist, bend[1], 5), 6.5 * b.build.thick), bone(beyond(elbow, bend[1], -5), beyond(wrist, bend[1], -5), 6.5 * b.build.thick)),
    legAs: (p, b, n) => {
      const { hip, knee, ankle, bend } = b.legs[n];
      const k = b.build.thick;
      footAt(p, b.legs[n], b.build.head > 1.2 ? 1 : 0.94, (q) => q.add(BONE, '-14,-6! -16,8 -10,15! 2,15 8,8 20,7 36,15! 46,14 40,7 22,-2 8,-10!').line('#2b2834', '20,2,1 28,12,2.5', '28,4,1 36,13,2.5'));
      p.add(BONE, bone(hip, [knee[0] - (knee[0] - hip[0]) * 0.05, knee[1] - (knee[1] - hip[1]) * 0.05], 14 * k), bone(beyond(knee, bend[1], 3), ankle, 11 * k), limb([[...beyond(knee, bend[1], -11 * k), 6], [...beyond(ankle, bend[1], -9 * k), 6]])).dots(BONE, 9 * k, beyond(knee, (bend[0] + bend[1]) / 2, 12 * k));
    },
  },
  /** Plates, bolts and hinges. */
  'metal body': {
    legs: 'trousers',
    chest: (p, b) => {
      p.at({ wide: b.her ? 0.86 : 1 }, (q) => {
        q.add('dark', '-26,120! 26,120! 26,170! -26,170!').line('second', '-27,134,5 27,134,5', '-27,146,5 27,146,5', '-27,158,5 27,158,5');
        q.add('main', '-58,4! -50,-6! 50,-6! 58,4! 52,112! 42,126! -42,126! -52,112!', '-46,162! 46,162! 52,176! 38,212! -38,212! -52,176!').add('second', '-58,8! 58,8! 57,20! -57,20!');
        q.add('dark', '-22,34! 40,34! 38,82! -22,82!').dots('#f3c85a', 11, [-4, 54]).line('dark', '-4,55,3 2,48,3').add('#a8322d', '14,42! 32,42! 32,50! 14,50!').add('#7fb592', '14,56! 32,56! 32,64! 14,64!').line('second', '-16,74,3 32,74,3');
        q.dots('second', 3.6, [-44, 34], [-42, 60], [-40, 86], [-36, 110], [40, 98], [34, 114], [-34, 178], [34, 178]).line('dark', '-22,96,4 20,96,4', '-20,105,4 18,105,4');
      });
    },
    armAs: (p, b, arm, near) => {
      const k = b.build.thick;
      const { shoulder: [x, y], elbow: [u, v], bend } = arm;
      p.add('dark', limb(armLimb(arm, [18 * k, 16 * k, 16 * k]), 'end'));
      p.at({ x, y, rot: -bend[0], size: k }, (q) => q.add('main', '-15,12! 15,12! 12,58! -12,58!').line('second', '-15,42,4 15,42,4').dots(near ? 'second' : 'main', 21, [0, 0]).dots('dark', 6, [0, 0]));
      p.at({ x: u, y: v, rot: -bend[1], size: k }, (q) => q.add('main', '-13,14! 13,14! 20,62! -20,62!').line('second', '-20,56,5 20,56,5').dots('second', 13, [0, 0]).dots('dark', 4, [0, 0]));
    },
    handAs: (p, b, { wrist: [x, y], bend }) => void p.at({ x, y, rot: -bend[1], size: b.build.thick }, (q) => q.add('dark', '-9,-10! 9,-10! 9,2! -9,2!').add('second', '-14,0! 14,0! 20,16 14,34! 6,30! 9,16 4,10! -4,10! -9,16 -6,30! -14,34! -20,16')),
    legAs: (p, b, n) => {
      const k = b.build.thick;
      const it = b.legs[n];
      const { hip: [x, y], knee: [u, v], bend } = it;
      p.add('dark', limb(legLimb(it, [24 * k, 22 * k, 22 * k]), 'both'));
      footAt(p, it, k, (q) => q.add('main', '-24,15! -24,0! -14,-14! 14,-14! 30,-6! 50,4! 50,15!').line('second', '-24,11,5 50,11,5'));
      const [thigh, shin] = [b.build.thigh, b.build.shin];
      p.at({ x, y, rot: -bend[0] }, (q) => q.add('main', `${-21 * k},8! ${21 * k},8! ${17 * k},${thigh - 24}! ${-17 * k},${thigh - 24}!`).line('second', `${-19 * k},${thigh - 40},5 ${19 * k},${thigh - 40},5`));
      p.at({ x: u, y: v, rot: -bend[1] }, (q) => q.add('main', `${-16 * k},22! ${16 * k},22! ${25 * k},${shin - 18}! ${-25 * k},${shin - 18}!`).line('second', `${-22 * k},${shin - 34},5 ${22 * k},${shin - 34},5`).dots('second', 19 * k, [0, 0]).dots('dark', 6 * k, [0, 0]));
    },
  },
  /** From the hips down a fish; on land one sits with it. */
  'fish tail': {
    legs: 'bare', perch: true,
    chest: (p, b) => {
      p.add('skin', trunk(b.her, 200));
      if (b.her) p.add('second', '-30,34! -34,50 -22,66 -4,62 2,48! -8,40 -18,38', '34,33! 38,50 26,66 8,62 3,48! 12,40 22,37').line('second', '-28,38,3 -26,10,3 -16,-2,3', '32,37,3 28,10,3 17,-2,3').fold('main', '0,49,1 -14,54,2 -26,58,3', '4,49,1 18,54,2 30,57,3');
      p.at({ wide: b.her ? 0.86 : 1 }, (q) => q.add('main', '-49,168! -24,160 0,172 24,160 50,166! 56,206! 0,216 -56,206!').add('second', '-50,164! -24,156 0,168 24,156 51,162! 50,174 24,168 0,181 -24,168 -50,176!'));
    },
    sleeve: { to: 0 },
    legAs: (p, b, n) => {
      if (n) return;
      const [it, k] = [both(b.legs), Math.max(0.9, b.build.thick)];
      const { knee: [x, y], ankle: [u, v], bend } = it;
      p.at({ x: u, y: v, rot: -bend[1] + (b.pose.seat === 'rock' ? -26 : 0), size: k }, fin);
      const tail = legLimb(it, [104 * k, 76 * k, 24 * k]);
      p.add('main', limb(tail, 'both')).add(dim('main'), shady(tail, 0.3));
      // Rows of scales, smaller towards the end.
      const row = (from: Point, to: Point, deg: number, t: number, wide: number, odd: boolean) => {
        const at: Point = [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t];
        const many = odd ? 3 : 4;
        p.at({ x: at[0], y: at[1], rot: -deg }, (q) => q.line('second', ...Array.from({ length: many }, (_, i) => { const c = (i - (many - 1) / 2) * wide * 0.21; const r = wide * 0.085; return `${c - r},-4,1.5 ${c},4,3.2 ${c + r},-4,1.5`; })));
      };
      [0.2, 0.36, 0.52, 0.68, 0.84].forEach((t, i) => row(it.hip, [x, y], bend[0], t, (100 - i * 7) * k, i % 2 === 1));
      [0.2, 0.36, 0.52].forEach((t, i) => row([x, y], [u, v], bend[1], t, (56 - i * 9) * k, i % 2 === 0));
    },
    astern: (p) => void p.at({ x: -158, y: -38, rot: 194, size: 0.95 }, (q) => { q.add('main', '-15,-60! -9,-10! 9,-10! 15,-60!'); fin(q); }),
  },
  /** A white tunic, and over it the great cloth that goes from the far shoulder to the near hip. */
  toga: {
    legs: 'bare', shoeOf: LEATHER,
    chest: (p, b) => {
      const k = b.her ? 0.8 : 1;
      bodice(p, b, 'light', waist(b), 0, null);
      p.fold('light-', '-22,12,2 -26,50,4 -34,96,2', '-6,10,2 -10,44,4 -18,78,2');
      p.at({ wide: k }, (q) => q.add('main', '20,-6! 44,6 62,26 64,60 56,100 54,146! 0,152 -52,146! -58,116! -30,104 0,66 12,24!')
        .fold(dim('main'), '40,12,2 30,70,7 -20,134,3', '54,36,2 46,90,7 8,142,3', '26,2,2 16,56,7 -34,118,3').line('second', '14,-2,5 4,28,5 -26,96,5 -54,120,5'));
    },
    skirt: { long: 0.92, flare: [32, 46] },
    over: (p, _, edge) => void p.add('third', strip(edge, [0.925, 0.975], [0.008, 0.992])),
    // The end of it is thrown over the far arm.
    plate: (p, b, arm, near) => { if (!near) p.add('main', limb(armLimb(arm, [46, 50, 60].map((w) => w * b.build.thick) as [number, number, number], 0.66), 'end')).fold(dim('main', true), armLimb(arm, [2, 6, 8], 0.65, 0.12)); },
    sleeve: { of: 'light', to: 0.4, wide: [40, 42, 42], edge: 'second' },
  },
  kimono: {
    legs: 'bare', legOf: 'dark', shoeOf: 'light',
    chest: (p, b) => {
      bodice(p, b, 'main', waist(b), 0, null);
      p.add('light', '-17,-9! 0,-2 16,-9! 22,4 8,40! -20,6!');
      p.add('skin', '-10,-12! 10,-12! 12,2 6,18! -8,2!');
      p.add('second', '17,-10! 26,0 22,30 -2,72! -12,66! 8,34 12,6!', '-17,-10! -26,0! -6,48 24,104! 34,94! 8,44 -8,6!');
    },
    skirt: { long: 0.95, flare: [26, 32], slit: true },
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
      if (near) p.at({ x: 5, y: 4 }, (q) => q.add('second', bag));
      p.add(near ? 'main' : dim('main'), bag);
    },
    sleeve: { wide: [38, 42, 40], edge: 'second' },
  },
  /** Of steel all over: the breast in two plates with a ridge, and a coloured coat under it. */
  armour: {
    ...PLATED,
    chest: (p, b) => {
      bodice(p, b, STEEL, waist(b), 0, null);
      p.add(IRON, '-24,-10! 0,-4 22,-11! 34,8 2,26 -34,8!').add('main', '-19,-12! 0,-7 17,-13! 24,2 1,14 -24,2!');
      p.at({ wide: b.her ? 0.76 : 1 }, (q) => {
        q.add(lit(STEEL), '-46,20! -20,30 6,34! 12,72 6,112! -20,108 -44,92! -52,56').add(IRON, '4,33! 12,32! 18,72 12,113! 4,113! 10,72').line(IRON, '-50,96,3 -20,111,4 6,116,4 36,110,4 52,98,3', '-52,116,3 0,130,4 50,117,3');
        q.dots('light', 3.6, [-42, 34], [-46, 84], [42, 36], [44, 86]).fold('light', '-34,34,2 -40,56,5 -36,82,2');
      });
    },
  },
  /** A coloured coat over the steel, with the arms of a house on it. */
  'knight’s coat': {
    ...PLATED,
    chest: (p, b) => {
      bodice(p, b, 'main', waist(b), 0, null);
      p.add(IRON, '-24,-10! 0,-4 22,-11! 34,8 2,26 -34,8!');
      p.at({ wide: b.her ? 0.78 : 1 }, (q) => {
        q.add('light', '-50,104! 4,58! 52,102! 52,124! 4,80! -50,126!');
        for (const [x, y, k] of [[-26, 54, 1], [32, 52, 1], [4, 116, 1.1]] as const) q.at({ x, y, size: k }, (r) => r.add('light', '0,-13! 4,-4! 13,-4! 6,2! 9,11! 0,6! -9,11! -6,2! -13,-4! -4,-4!'));
      });
    },
  },
  /** A soldier of two or three hundred years ago: white belts crossed over the breast, white breeches, black gaiters. */
  'old uniform': {
    legs: 'boots', legOf: 'light', boot: 0.56,
    chest: (p, b) => {
      const hem = b.bent ? 202 : 164;
      p.add('light', trunk(b.her, 176));
      jacket(p, b, 'main', hem, 150);
      p.at({ wide: b.her ? 0.76 : 1 }, (q) => {
        q.add('second', '-15,-10! -32,4 -36,34! -24,60 -6,120! 2,148! -2,80 -14,14', '14,-11! 32,3 38,33! 28,60 14,120! 8,148! 8,80 16,13');
        q.dots(GOLD, 4, [-28, 24], [-23, 46], [-15, 70], [-8, 94], [31, 23], [26, 46], [20, 70], [14, 94]);
        q.add('light', '-19,-12! 0,-5 17,-13! 23,2 10,20! 14,44! 3,34! -6,46! -6,20! -21,4!');
        q.add('light', '-54,22! -38,8! 54,130! 54,148! 44,148!', '52,20! 38,8! -52,126! -52,146! -42,146!').add('light-', '50,126! 54,130! 54,148! 44,148! 38,140!', '-46,120! -52,126! -52,146! -42,146! -36,134!').add(GOLD, '-9,66! 11,66! 11,88! -9,88!').line('light-', '-3,72,2 5,82,2', '5,72,2 -3,82,2');
        q.add(GOLD, '-62,16! -30,2! -28,11! -60,26!', '30,2! 60,15! 58,25! 28,11!');
      });
    },
    // The tails of the coat hang behind and turn back white at the corners.
    over: (p, b) => {
      if (b.bent) return;
      p.at(b.chest, (q) => q.add('main', '-54,160! -20,164! -26,220 -34,284! -66,280! -62,220').add('second', '-34,284! -66,280! -62,236! -44,258'));
    },
    sleeve: { cuff: 'second', wide: [40, 33, 27] },
  },
  /** An Indian shirt down to the knee, over narrow white trousers. */
  kurta: {
    legs: 'trousers', legOf: 'light', shoeOf: LEATHER,
    chest: (p, b) => {
      bodice(p, b, 'main', waist(b), 0, null);
      p.at({ wide: b.her ? 0.8 : 1 }, (q) => q.add('second', '-17,-12! 0,-5 16,-13! 22,0 14,10! 14,84! 6,94! -2,84! -3,10! -20,2!').add('light', '-12,-10! 1,-5 12,-11! 9,4! 9,30! 2,30! 1,4!').dots(GOLD, 3.4, [6, 42], [6, 56], [6, 70]));
      p.fold('main-', '-30,60,2 -26,110,5 -30,134,3');
    },
    skirt: { long: 0.5, flare: [18, 34] },
    over: (p, b, edge) => {
      p.add('second', strip(edge, [0.415, 0.475], [0.01, 0.99])).line(GOLD, ...[0.12, 0.3, 0.48, 0.66, 0.84].map((a) => { const [x, y] = edge(0.445, a); return `${x - 5},${y},4 ${x + 5},${y},4`; }));
      if (!b.her) p.at(b.chest, (q) => q.add('light', '-46,8! -26,-6! -14,2 -18,60 -26,130 -30,190! -54,186! -50,120 -46,60').line('second', '-29,176,4 -52,173,4', '-28,166,2.5 -51,163,2.5').fold('light-', '-34,14,2 -32,70,4 -40,164,5'));
    },
    sleeve: { wide: [40, 35, 32], cuff: 'second' },
  },
  /** A wide shirt with needlework round the neck, as men wear it in West Africa. */
  dashiki: {
    legs: 'trousers', legOf: 'third', shoeOf: LEATHER,
    chest: (p, b) => {
      bodice(p, b, 'main', b.bent ? 202 : 226, 6, null);
      p.at({ wide: b.her ? 0.8 : 1 }, (q) => {
        q.add('light', '-26,-6! 0,2 25,-7! 36,16 24,52 4,96! -18,52 -34,16!').add('other', '-20,-6! 0,4 19,-7! 28,16 18,48 4,80! -12,48 -26,16!').add('skin', '-13,-11! 0,-8 12,-12! 15,4 3,34! -14,6!');
        q.dots('light', 3.4, [-18, 22], [-8, 44], [23, 22], [14, 44], [3, 62]);
        const y = b.bent ? 178 : 196;
        for (const x of [-42, -14, 14, 42]) q.add('light', `${x},${y - 13}! ${x + 13},${y}! ${x},${y + 13}! ${x - 13},${y}!`).add('other', `${x},${y - 6}! ${x + 6},${y}! ${x},${y + 6}! ${x - 6},${y}!`);
      });
    },
    sleeve: { to: 0.62, wide: [46, 48, 50], edge: 'other' },
  },
  /** A printed cloth wound round under the arms, down to the ankles, and beads. */
  'wrap dress': {
    waisted: true, legs: 'bare', barefoot: true,
    chest: (p) => {
      p.add('skin', trunk(true, 60)).add('main', '-46,34! -20,41 2,45 24,40 48,32! 50,54 42,84 29,122! 0,130 -28,122! -34,88 -43,54').add('main-', '48,32! 50,54 42,84 29,122! 16,127! 24,84 34,44!');
      p.add('second', '-46,34! -20,41 2,45 24,40 48,32! 49.5,43! 24,51 2,56 -20,52 -45,45!');
      p.line('#c8922e', '-20,4,6 0,16,6 20,3,6').line('light', '-26,10,5 0,26,5 26,9,5').dots('#a8322d', 6, [1, 32]);
    },
    skirt: { long: 0.94, flare: [18, 40] },
    over: (p, b, edge) => {
      for (const [t, wide] of [[0.2, 0.055], [0.46, 0.055], [0.72, 0.055]] as const) p.add('other', strip(edge, [t, t + wide], [0.01, 0.99]));
      for (const t of [0.35, 0.61, 0.86]) for (const a of [0.14, 0.38, 0.62, 0.86]) { const [x, y] = edge(t, a); p.add('light', `${x},${y - 12}! ${x + 10},${y}! ${x},${y + 12}! ${x - 10},${y}!`).dots('other', 3.6, [x, y]); }
      // The end of it is tucked in at the waist.
      if (!b.bent) p.at(b.chest, (q) => q.add('main+', '-6,108! 26,104! 30,122! 20,190 8,236! -4,232! 2,180 -2,128!').add('second', '7,238! -5,234! -4,222! 10,225!'));
    },
    sleeve: { to: 0 },
  },
  /** With the cross of who goes on a crusade. */
  'crusader’s coat': {
    ...PLATED,
    chest: (p, b) => {
      bodice(p, b, 'main', waist(b), 0, null);
      p.add(IRON, '-24,-10! 0,-4 22,-11! 34,8 2,26 -34,8!');
      p.at({ wide: b.her ? 0.78 : 1 }, (q) => q.add('cross', '0,38! 16,38! 16,60! 40,60! 40,75! 16,75! 16,122! 0,122! 0,75! -24,75! -24,60! 0,60!'));
    },
  },
  /** Bands of steel over a red tunic, and strips of leather over the skirt. */
  'roman armour': {
    legs: 'bare', shoeOf: LEATHER,
    chest: (p, b) => {
      bodice(p, b, STEEL, waist(b), 0, null);
      p.add('main', '-22,-10! 0,-3 21,-11! 30,8 8,24 -8,22 -30,9!');
      p.at({ wide: b.her ? 0.62 : 1 }, (q) => q.line(IRON, ...[50, 72, 94, 116].map((y) => `-52,${y},4 0,${y + 8},4 52,${y},4`)));
    },
    skirt: { long: 0.36, flare: [28, 42] },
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
      bodice(p, b, 'main', waist(b), 0, null);
      p.add('dark', '-22,-10! 0,0 21,-11! 32,8 6,32 -32,8!');
      p.at({ wide: b.her ? 0.62 : 1 }, (q) => q.line('light', ...[44, 53, 78, 87, 112, 121].map((y) => `-50,${y},3 0,${y + 7},3 50,${y},3`)));
    },
    skirt: { long: 0.3, flare: [32, 50] },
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
  'royal robe': { ...ROYAL, skirt: { long: 0.985, flare: [40, 100] }, his: ROYAL },
} satisfies Record<string, Outfit>;
