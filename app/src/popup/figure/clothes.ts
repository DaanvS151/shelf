/** Clothes: how the back, the arms and the legs are dressed. They follow the body, so they fit in every pose. */
import { armLimb, footOf, hand, legLimb, shoe, type Arm, type Body, type Leg, type Point } from './body';
import { limb, type Joint, type Knot, type Paper, type Pen, type Shape } from './shape';

export interface Skirt {
  /** How far down the leg: 0.5 is the knee, 1 the ankle. */
  long: number;
  /** How far it stands off the legs, at the hips and at the hem. */
  flare: [number, number];
  of?: Paper;
  folds?: Paper | false;
  /** Open at the front: a coat. */
  slit?: boolean;
  /** The hem in tatters. */
  torn?: boolean;
}
export interface Outfit {
  legs: 'trousers' | 'shorts' | 'breeches' | 'boots' | 'bare' | 'wide';
  legOf?: Paper;
  /** The lower half of the leg with breeches: stockings or bare skin. */
  sockOf?: Paper;
  shoeOf?: Paper;
  barefoot?: boolean;
  /** Everything over the chest, in the measures of the chest: 0,0 the neck, 0,200 the hips. */
  chest: (p: Pen, b: Body) => void;
  skirt?: Skirt;
  /** Over the skirt as well, for instance an apron. */
  over?: (p: Pen, b: Body, edge: (t: number, across: number) => Point) => void;
  /** `far`: the other arm in another paper. */
  sleeve?: { of?: Paper; far?: Paper; to?: number; wide?: [number, number, number]; cuff?: Paper; edge?: Paper };
  /** On top of a sleeve: a shoulder plate, or what hangs from it. */
  plate?: (p: Pen, b: Body, arm: Arm, near: boolean) => void;
  gloves?: Paper;
  /** Bands round the arms and the legs. */
  hoops?: Paper;
  /** How far down the leg the boots begin, and how thick the legs are in it. */
  boot?: number;
  bulk?: number;
  torn?: boolean;
  /** The other leg in another paper. */
  farLegOf?: Paper;
  /** What there is instead of a shoe, of the legs, of the arms and of a hand: hooves, bones, the tail of a fish. */
  foot?: (p: Pen, n: 0 | 1) => void;
  legAs?: (p: Pen, b: Body, n: 0 | 1) => void;
  armAs?: (p: Pen, b: Body, arm: Arm, near: boolean) => void;
  handAs?: (p: Pen, b: Body, arm: Arm, near: boolean) => void;
  /** A child on the way: how round, 1 is soon. */
  belly?: number;
  /** What comes with it: a bride has a veil. */
  brings?: string[];
  /** Nobody can stand with it: they sit on a rock. */
  perch?: boolean;
  /** What sticks out of the water behind whoever swims. */
  astern?: (p: Pen, b: Body) => void;
  /** The paper behind it all, if it isn't the cream one. */
  back?: `#${string}`;
  /** What a man has on by that name, if it is something else. */
  his?: Outfit;
}

/** Both sides of the chest from the neck down to the hem. */
const HIS: Point[] = [[17, 1], [40, 12], [56, 24], [60, 48], [53, 96], [48, 138], [52, 182]];
const HERS: Point[] = [[16, 1], [35, 10], [45, 24], [43, 52], [35, 86], [27, 122], [44, 170]];
const sideOf = (her: boolean, hem: number, out = 0): Point[] => {
  const all = her ? HERS : HIS;
  const last = all.at(-1)!;
  return [...all.filter(([, y]) => y < hem - 8).map(([x, y], n): Point => [x + (n > 1 ? out : 0), y]), hem > last[1] ? [last[0] + (hem - last[1]) * 0.2 + out, hem] : [last[0] + out - 2, hem]];
};
const knot = ([x, y]: Point, corner = false): Knot => ({ x, y, corner });
/** The whole of it, or only the left or the right half, open like a jacket. */
export function trunk(her: boolean, hem = 204, out = 0): Knot[] {
  const right = sideOf(her, hem, out);
  const left = right.map(([x, y]): Point => [-x, y]);
  return [knot(left[0], true), ...left.slice(1, -1).map((k) => knot(k)), knot(left.at(-1)!, true), knot([0, hem + 5]), knot(right.at(-1)!, true), ...right.slice(1, -1).reverse().map((k) => knot(k)), knot(right[0], true)];
}
/** The two sides of an open coat; `open` is how far down one sees what is under it. */
export function halves(her: boolean, hem = 204, open = 118, out = 0): [Knot[], Knot[]] {
  const right = sideOf(her, hem, out);
  const half = (s: 1 | -1): Knot[] => [knot([s * right[0][0], 0], true), ...right.slice(1, -1).map(([x, y]) => knot([s * x, y])), knot([s * right.at(-1)![0], right.at(-1)![1]], true), knot([s * 14 + 4, hem + 7]), knot([4 - s, hem + 8], true), knot([7 - s, open], true), knot([s * 14, open * 0.45])];
  return [half(-1), half(1)];
}

const long = (b: Body, up: number, bent = 203) => (b.bent ? bent : up);
const shirt = (p: Pen, tie?: Paper) => {
  p.add('light', '-20,-2! -10,-6 16,-4! 24,26 18,80 8,122! -6,70 -20,24');
  if (tie) p.add(tie, '1,10! 11,10! 14,20! 16,80 7,104! -1,80 4,19!');
};
const buttons = (p: Pen, of: Paper, x: number, from: number, to: number, many = 4) => p.dots(of, 4.5, ...Array.from({ length: many }, (_, n): Point => [x + n * 0.6, from + ((to - from) * n) / (many - 1)]));
const belt = (p: Pen, her: boolean, of: Paper, y = her ? 116 : 138) => { const w = her ? 28 : 50; p.add(of, `${-w},${y}! 0,${y + 7} ${w},${y}! ${w + 1},${y + 17}! 0,${y + 24} ${-w - 1},${y + 17}!`); };

/** All round the chest, so many. */
const hoops = (p: Pen, of: Paper, her: boolean, from: number, to: number, step: number, wide: number) => {
  const side = sideOf(her, 230);
  const at = (y: number) => { const n = Math.max(1, side.findIndex((q) => q[1] >= y)); const [[a, b], [c, e]] = [side[n - 1], side[n]]; return a + ((c - a) * (y - b)) / (e - b) - 1; };
  for (let y = from; y < to; y += step) p.add(of, [knot([-at(y), y], true), knot([0, y + 5]), knot([at(y), y], true), knot([at(y + wide), y + wide], true), knot([0, y + wide + 5]), knot([-at(y + wide), y + wide], true)]);
};
type Edge = (t: number, across: number) => Point;
/** A band all along the hem; `wave` for fur. */
const band = (edge: Edge, from: number, to: number, wave = 0, many = 8): Knot[] => {
  const row = (t: number, s: number) => Array.from({ length: many + 1 }, (_, n) => knot(edge(t + (n % 2 ? s * wave : 0), n / many), n === 0 || n === many));
  return [...row(from, -1), ...row(to, 1).reverse()];
};
/** Down the front of a skirt, from so far to so far across. */
const panel = (edge: Edge, from: number, to: number, a: number, c: number): Knot[] => {
  const ts = [from, from + (to - from) * 0.3, from + (to - from) * 0.65, to];
  return [...ts.map((t, n) => knot(edge(t, a), n === 0 || n === 3)), ...ts.map((t, n) => knot(edge(t, c), n === 0 || n === 3)).reverse()];
};
const GOLD: Paper = '#d3a13a';
const LEATHER: Paper = '#6b452c';
const rope = (p: Pen, b: Body, of: Paper) => { const y = b.her ? 118 : 140; const w = b.her ? 29 : 50; p.line(of, `${-w},${y},7 0,${y + 7},7 ${w},${y},7`); if (!b.bent) p.line(of, `14,${y + 6},6 20,${y + 60},5 17,${y + 112},8`, `10,${y + 6},6 9,${y + 50},5 5,${y + 84},8`); };

/** The measures of a sleeve and a trouser leg, before somebody is thin or stout. */
const SLEEVE: [number, number, number] = [35, 33, 25];

export const OUTFITS = {
  suit: {
    legs: 'trousers',
    chest: (p, b) => { shirt(p, 'dark'); p.add('main', ...halves(b.her, long(b, 220))); p.fold('second', '-14,8,2 -8,46,8 8,112,1', '20,8,2 20,50,7 10,112,1'); },
    sleeve: { cuff: 'light' },
  },
  shirt: {
    legs: 'trousers',
    chest: (p, b) => { p.add('main', trunk(b.her, 200)); p.fold('second', '4,14,2 6,110,3 4,198,2'); p.add('main', '-20,-4! 0,8 20,-6! 28,12 12,26! 2,12! -12,26! -26,12'); belt(p, b.her, 'dark', b.her ? 118 : 184); },
    sleeve: { cuff: 'main' },
  },
  /** A shirt with rolled sleeves, a waistcoat or braces. */
  waistcoat: {
    legs: 'trousers',
    chest: (p, b) => { p.add('light', trunk(b.her, 196)); p.add('main', ...halves(b.her, long(b, 196), 74, -7)); buttons(p, 'dark', 6, 92, 178); p.add('light', '-20,-4! 0,8 20,-6! 26,10 10,24! 2,12! -10,24! -24,10'); },
    sleeve: { of: 'light', to: 0.62, wide: [35, 35, 32], edge: 'second' },
  },
  braces: {
    legs: 'trousers', legOf: 'second',
    chest: (p, b) => { p.add('main', trunk(b.her, 200)); p.line('dark', '-32,14,8 -27,100,8 -30,202,8', '34,14,8 36,100,8 32,202,8'); p.add('light', '-22,-4! 0,8 20,-6! 30,12 12,26! 2,12! -12,26! -28,12'); },
    sleeve: { to: 0.95 },
  },
  jersey: {
    legs: 'trousers',
    chest: (p, b) => { p.add('main', trunk(b.her, long(b, 208))); p.add('second', '-17,-5! 0,6 17,-6! 22,8 2,20 -20,9!', `${b.her ? -46 : -54},${long(b, 208) - 14}! 0,${long(b, 208) - 6} ${b.her ? 45 : 53},${long(b, 208) - 14}! ${b.her ? 47 : 54},${long(b, 208) + 1}! 0,${long(b, 208) + 6} ${b.her ? -47 : -54},${long(b, 208) + 1}!`); },
    sleeve: { cuff: 'second' },
  },
  /** Baseball, football: short sleeves and a stripe. */
  kit: {
    legs: 'breeches', legOf: 'light', sockOf: 'main',
    chest: (p, b) => { p.add('light', trunk(b.her, long(b, 206))); p.line('main', '-40,16,5 -36,100,5 -40,200,5', '-18,8,5 -14,100,5 -16,202,5', '6,8,5 9,100,5 8,204,5', '30,12,5 32,100,5 32,202,5'); belt(p, b.her, 'dark', 186); p.add('main', '-17,-5! 0,6 17,-6! 20,6 2,16 -19,7!'); },
    sleeve: { of: 'light', to: 0.52, wide: [36, 34, 32], cuff: 'main', edge: 'second' },
  },
  football: {
    legs: 'shorts', legOf: 'light', sockOf: 'main',
    chest: (p, b) => { p.add('main', trunk(b.her, long(b, 208))); p.add('light', '-17,-5! 0,12 17,-6! 22,4 2,24 -20,6!'); },
    sleeve: { to: 0.5, wide: [36, 34, 32], cuff: 'light' },
  },
  coat: {
    legs: 'trousers', legOf: 'dark',
    chest: (p, b) => { shirt(p, 'dark'); p.add('main', ...halves(b.her, 158, 86, 2)); p.add('second', '-18,-3! -32,8 -26,40 6,92! -2,44 -10,16', '18,-4! 34,8 30,42 8,92! 14,44 14,14'); },
    skirt: { long: 0.56, flare: [30, 42], folds: 'second', slit: true },
    over: (p, b) => p.at(b.chest, (q) => buttons(q, 'dark', 8, 112, 190, 3)),
    sleeve: { wide: [38, 36, 29], cuff: 'second' },
  },
  'frock coat': {
    legs: 'trousers', legOf: 'second',
    chest: (p, b) => { p.add('light', '-22,-2! 0,4 20,-4! 26,30 20,90 6,110! -10,80 -24,30'); p.add('second', '-22,44! -8,80 6,100! 18,80 28,44! 34,100 32,150! 6,166 -26,150! -26,96'); p.add('dark', '-14,8! 1,15 16,8! 16,27! 2,20 -14,27!'); p.add('main', ...halves(b.her, 158, 150, 0)); p.fold('second', '-17,4,2 -20,46,10 -2,132,1', '19,4,2 27,46,9 12,132,1'); },
    skirt: { long: 0.5, flare: [28, 30], folds: 'second', slit: true },
    sleeve: { cuff: 'light' },
  },
  uniform: {
    legs: 'trousers',
    chest: (p, b) => { p.add('main', trunk(b.her, long(b, 214))); p.add('second', '-19,-6! 0,4 19,-8! 24,8 2,20 -22,8!'); p.fold('second', '4,20,2 6,120,3 5,136,2'); buttons(p, 'light', 14, 40, 122); belt(p, b.her, 'dark', 144); },
    sleeve: { wide: [37, 34, 27], cuff: 'second' },
  },
  officer: {
    legs: 'boots', legOf: 'second',
    chest: (p, b) => { p.add('main', trunk(b.her, long(b, 218))); p.add('light', '-14,-4! 0,2 14,-5! 16,14 6,30!', '26,50! 48,48! 48,57! 26,59!'); p.add('dark', '1,12! 10,12! 12,26! 6,54! 1,26!'); p.fold('second', '-18,0,3 -16,30,10 5,64,1', '18,-2,3 20,30,9 8,64,1'); belt(p, b.her, 'dark', 144); p.add('dark', '-38,12! -26,6! 46,140! 34,146!'); },
    sleeve: { wide: [38, 35, 28], cuff: 'second' },
  },
  /** To the knee, with a belt: the old days. */
  tunic: {
    legs: 'boots', legOf: 'second',
    chest: (p, b) => { p.add('main', trunk(b.her, b.her ? 122 : 142)); p.add('second', '-17,-4! 4,34! 19,-5! 26,8 5,50! -24,8!'); },
    skirt: { long: 0.36, flare: [28, 38], folds: 'second' },
    over: (p, b) => p.at(b.chest, (q) => belt(q, b.her, 'dark')),
    sleeve: { wide: [38, 35, 27], cuff: 'second' },
  },
  /** Down to the ground. */
  robe: {
    legs: 'bare', legOf: 'dark',
    chest: (p, b) => { p.add('main', trunk(b.her, b.her ? 122 : 142)); p.add('second', '-17,-4! 4,40! 19,-5! 28,8 5,60! -26,8!'); },
    skirt: { long: 0.97, flare: [30, 44], folds: 'second' },
    sleeve: { wide: [38, 44, 50], edge: 'second' },
  },
  dress: {
    legs: 'bare',
    chest: (p, b) => { p.add('main', trunk(true, 122)); p.add('light', '-19,-6! 0,4 19,-7! 30,10 10,24! 1,12! -10,24! -28,11'); void b; },
    skirt: { long: 0.56, flare: [26, 66], folds: 'second' },
    over: (p, b) => p.at(b.chest, (q) => belt(q, true, 'second', 110)),
    sleeve: { to: 0.36, wide: [33, 34, 34], edge: 'second' },
  },
  'long dress': {
    legs: 'bare', legOf: 'dark',
    chest: (p) => { p.add('main', trunk(true, 122)); p.add('light', '-16,-12! 0,-4 17,-13! 20,6 2,18 -18,8!'); p.fold('second', '2,18,2 4,70,4 2,116,2'); },
    skirt: { long: 0.98, flare: [30, 78], folds: 'second' },
    over: (p, b) => p.at(b.chest, (q) => belt(q, true, 'second', 112)),
    sleeve: { wide: [38, 31, 21], cuff: 'light' },
  },
  gown: {
    legs: 'bare', legOf: 'dark',
    chest: (p) => { p.add('skin', '-15,-6! 15,-7! 38,12 34,34 0,44 -34,34 -38,12'); p.add('main', '-44,24! -20,36 0,44 22,34 44,22! 42,56 34,90 27,124! 0,130 -27,124! -35,86 -43,54'); p.line('light', '-40,28,5 0,46,5 40,26,5'); },
    skirt: { long: 0.99, flare: [36, 104], folds: 'second' },
    sleeve: { to: 0.34, wide: [40, 40, 32], cuff: 'light' },
  },
  blouse: {
    legs: 'bare',
    chest: (p) => { p.add('light', trunk(true, 122)); p.fold('second', '2,10,2 4,70,3 2,116,2'); p.add('light', '-19,-6! 0,4 19,-7! 30,10 10,24! 1,12! -10,24! -28,11'); },
    skirt: { long: 0.62, flare: [22, 34], folds: 'second' },
    over: (p, b) => p.at(b.chest, (q) => belt(q, true, 'dark')),
    sleeve: { of: 'light', edge: 'second', cuff: 'light', wide: [34, 32, 22] },
    his: {
      legs: 'trousers',
      chest: (p) => { p.add('light', trunk(false, 200)); p.fold('second', '4,14,2 6,110,3 4,198,2'); p.add('light', '-20,-6! 0,6 20,-7! 30,12 10,30! 2,12! -10,30! -28,12'); belt(p, false, 'dark', 182); },
      sleeve: { of: 'light', cuff: 'light', edge: 'second', wide: [40, 42, 30] },
    },
  },
  apron: {
    legs: 'bare', legOf: 'dark',
    chest: (p) => { p.add('main', trunk(true, 122)); p.add('light', '-24,34! 26,32! 26,120! -26,120!', '-15,-7! 0,2 16,-8! 26,8 2,20 -24,9!'); p.line('light', '-28,10,7 -22,40,7', '30,9,7 24,40,7'); },
    skirt: { long: 0.94, flare: [28, 60], folds: 'second' },
    over: (p, b, edge) => {
      const ts: [number, boolean][] = [[0.04, true], [0.3, false], [0.6, false], [0.82, false]];
      p.add('light', [...ts.map(([t, c]) => knot(edge(t, 0.24), c)), knot(edge(0.89, 0.32)), knot(edge(0.9, 0.54)), knot(edge(0.89, 0.8)), ...ts.reverse().map(([t, c]) => knot(edge(t, 0.9), c))]);
      p.fold('second', ...[0.44, 0.66].map((f) => [0.3, 0.5, 0.7, 0.86].map((t, n): Joint => [...edge(t, f), 1 + n * 1.6])));
      p.at(b.chest, (q) => q.add('light', '-26,118! -48,104 -62,110 -54,126 -28,126!', '-28,122! -44,134 -52,160! -40,162! -26,130!', '-28,112! 0,119 28,112! 29,126! 0,133 -29,126!'));
    },
    sleeve: { wide: [34, 30, 22], cuff: 'light' },
    his: {
      legs: 'trousers',
      chest: (p) => { p.add('light', trunk(false, 200)); p.add('second', '-18,-9! 0,-1 17,-10! 26,6 10,20! 5,42! -6,22! -25,9'); p.line('main', '-26,14,7 -23,60,7', '28,12,7 27,58,7'); p.add('main', '-28,56! 32,54! 40,104 50,136! 52,204! 0,210 -52,204! -50,136! -40,104'); p.line('second', '-50,142,6 0,148,6 50,142,6'); },
      skirt: { long: 0.5, flare: [24, 24], folds: 'second' },
      over: (p) => void p,
      sleeve: { of: 'light', to: 0.64, wide: [37, 36, 33], edge: 'second' },
    },
  },
  /** In court. */
  'judge’s robe': {
    legs: 'bare', legOf: 'dark',
    chest: (p, b) => { p.add('main', trunk(b.her, b.her ? 122 : 142)); p.add('dark', '-26,-6! -10,-10 -4,44 -2,140! -26,140! -30,60', '22,-8! 10,-10 14,44 20,140! 42,140! 38,60'); p.add('light', '-16,-14! 0,-7 15,-15! 17,-2! 0,6 -17,0!', '-4,2! 3,2! -2,44! -14,42!', '4,2! 10,2! 20,40! 8,44!'); },
    skirt: { long: 0.97, flare: [34, 46], folds: 'second' },
    over: (p, _, edge) => void p.add('dark', panel(edge, 0.08, 0.97, 0.22, 0.4), panel(edge, 0.08, 0.97, 0.66, 0.84)),
    sleeve: { wide: [40, 46, 52], edge: 'second' },
  },
  'white coat': {
    legs: 'trousers', legOf: 'dark',
    chest: (p, b) => { p.add('main', '-20,-2! -10,-6 16,-4! 24,26 18,80 8,122! -6,70 -20,24'); p.add('dark', '1,10! 11,10! 14,20! 16,70 7,96! -1,70 4,19!'); p.add('light', ...halves(b.her, 158, 100, 2)); p.line('second', '-16,6,3 -10,40,3 6,96,3', '20,6,3 20,44,3 9,96,3', '22,146,3 46,144,3'); },
    skirt: { long: 0.5, flare: [28, 34], of: 'light', folds: 'second', slit: true },
    sleeve: { of: 'light', edge: 'second' },
  },
  dungarees: {
    legs: 'trousers', legOf: 'main',
    chest: (p, b) => { p.add('light', trunk(b.her, 200)); p.add('main', '-40,96! 0,100 44,92! 50,150 52,206! 0,211 -52,206! -50,150'); p.line('main', '-32,12,12 -30,98,12', '36,12,12 38,96,12'); p.add('second', '-16,118! 22,116! 23,148! -14,152!'); },
    sleeve: { of: 'light', to: 0.6, wide: [37, 36, 33], edge: 'second' },
  },
  nightshirt: {
    legs: 'bare', barefoot: true,
    chest: (p, b) => { p.add('light', trunk(b.her, b.her ? 122 : 142)); p.fold('second', '3,14,2 5,60,3 3,104,2'); p.add('light', '-19,-6! 0,4 19,-7! 28,8 10,20! 1,10! -10,20! -26,9'); },
    skirt: { long: 0.6, flare: [28, 42], of: 'light', folds: 'second' },
    sleeve: { of: 'light', edge: 'second', wide: [36, 35, 30] },
  },
  pyjamas: {
    legs: 'trousers', shoeOf: 'second',
    chest: (p, b) => { p.add('main', trunk(b.her, long(b, 214))); p.line('light', '-40,18,4 -36,110,4 -40,198,4', '-16,14,4 -12,110,4 -14,204,4', '28,14,4 32,110,4 30,202,4'); p.add('second', '-19,-6! 4,30! 19,-7! 27,8 5,46! -25,9!'); },
    sleeve: { cuff: 'light' },
  },
  raincoat: {
    legs: 'trousers', legOf: 'dark',
    chest: (p, b) => { p.add('light', '-18,-4! 0,2 17,-6! 20,20 4,50! -16,20'); p.add('main', ...halves(b.her, b.her ? 134 : 156, 58, 3)); p.add('second', '-20,-14! -38,2 -34,30 2,72! -6,38 -14,12', '18,-16! 36,0 34,28 8,72! 14,36 13,8'); buttons(p, 'dark', -18, 84, b.her ? 100 : 118, 2); buttons(p, 'dark', 24, 84, b.her ? 100 : 118, 2); },
    skirt: { long: 0.62, flare: [30, 50], folds: 'second', slit: true },
    over: (p, b) => p.at(b.chest, (q) => { belt(q, b.her, 'dark', b.her ? 114 : 136); const y = b.her ? 117 : 139; q.open('light', `0,${y}! 20,${y}! 20,${y + 21}! 0,${y + 21}!`, `6,${y + 6}! 14,${y + 6}! 14,${y + 15}! 6,${y + 15}!`); }),
    sleeve: { wide: [40, 38, 33], cuff: 'second' },
  },
  'fur coat': {
    legs: 'bare', legOf: 'dark',
    chest: (p, b) => { p.add('main', trunk(b.her, b.her ? 134 : 156, 4)); p.fold('second', '6,60,2 8,110,3 9,150,2'); p.add('second', '-18,-16! -36,-14 -46,4! -56,18 -48,34! -46,52 -28,52! -16,70 2,66! 18,72 24,54! 42,52 42,34! 54,18 42,4! 36,-14 18,-17! 14,6 4,26 -8,8'); },
    skirt: { long: 0.7, flare: [34, 50], folds: 'second', slit: true },
    over: (p, _, edge) => void p.add('second', band(edge, 0.93, 1.0, 0.025)).line('second', ...[[0.3, 0.2], [0.42, 0.34], [0.34, 0.78], [0.55, 0.16], [0.6, 0.42], [0.5, 0.82], [0.74, 0.26], [0.76, 0.76]].map(([t, a]) => { const [x, y] = edge(t, a); return `${x},${y - 7},1 ${x + 1},${y},4 ${x + 1},${y + 7},1`; })),
    sleeve: { wide: [44, 42, 38], cuff: 'second' },
  },
  cassock: {
    legs: 'bare', legOf: 'dark',
    chest: (p, b) => { p.add('main', trunk(b.her, b.her ? 122 : 142)); p.add('light', '-16,-15! 0,-8 15,-16! 17,-3! 0,5 -17,-1!'); p.dots('second', 3.6, ...[16, 34, 52, 70, 88, 106].map((y): Point => [9 + y * 0.02, y])); },
    skirt: { long: 0.98, flare: [34, 44], folds: 'second' },
    over: (p, b, edge) => { p.at(b.chest, (q) => { belt(q, b.her, 'second'); if (!b.bent) q.add('second', '-22,146! -2,150! 2,262! -8,252! -20,262!'); }); p.dots('second', 3.6, ...[0.36, 0.44, 0.52, 0.6, 0.68, 0.76].map((t) => edge(t, 0.62))); },
    sleeve: { wide: [37, 35, 30], edge: 'second' },
  },
  /** A nun's; a man in it is a monk. */
  habit: {
    legs: 'bare', legOf: 'dark',
    chest: (p) => { p.add('main', trunk(true, 122, 2)); p.add('light', '-20,-14! 0,-6 18,-15! 38,6 36,36 6,54 -28,40 -38,10'); },
    skirt: { long: 0.99, flare: [28, 52], folds: false },
    over: (p, b, edge) => { p.add('second', panel(edge, 0.05, 0.97, 0.36, 0.72)); p.fold('second', [0.3, 0.55, 0.8, 0.96].map((t, n): Joint => [...edge(t, 0.17), 1 + n * 1.3])); p.at(b.chest, (q) => { rope(q, b, 'light'); }); },
    sleeve: { wide: [38, 42, 48], edge: 'second' },
    his: {
      legs: 'bare', legOf: 'dark', shoeOf: LEATHER,
      chest: (p) => { p.add('main', trunk(false, 142, 2)); p.fold('second', '4,50,2 6,110,4 4,142,2'); p.add('second', '-20,-18! -48,-14 -62,14 -50,40 -14,54 14,56 42,38 50,16 34,-2 17,-12! 10,8 -8,10 -20,-2'); p.add('main', '-22,-20! -46,-12 -54,10 -42,28 -14,40 12,42 34,28 40,14 28,0 16,-10! 10,12 -10,14 -20,0'); },
      skirt: { long: 0.98, flare: [30, 44], folds: 'second' },
      over: (p, b) => p.at(b.chest, (q) => rope(q, b, 'light')),
      sleeve: { wide: [40, 46, 54], edge: 'second' },
    },
  },
  'dressing gown': {
    legs: 'trousers', legOf: 'light', shoeOf: 'second',
    chest: (p, b) => { p.add('light', '-20,-4! 0,2 18,-6! 24,26 8,110! -18,30'); p.line('second', '-4,10,2 0,60,2 4,100,2', '10,8,2 12,40,2 10,80,2'); p.add('main', ...halves(b.her, b.her ? 134 : 156, 112, 3)); p.add('second', '-18,-10! -36,2 -36,40 -14,96 6,122! 2,80 -8,40 -10,10', '17,-12! 36,0 38,38 26,84 8,122! 16,70 18,34 13,6'); },
    skirt: { long: 0.78, flare: [30, 42], folds: 'second', slit: true },
    over: (p, b, edge) => { p.add('second', band(edge, 0.94, 1, 0, 4)); p.at(b.chest, (q) => { belt(q, b.her, 'second', b.her ? 112 : 134); const y = b.her ? 124 : 146; if (!b.bent) q.line('second', `12,${y},8 22,${y + 40},7 20,${y + 84},9`, `8,${y},8 6,${y + 34},7 0,${y + 66},9`); }); },
    sleeve: { wide: [39, 37, 34], cuff: 'second' },
  },
  'swimming costume': {
    legs: 'shorts', legOf: 'main', sockOf: 'skin', barefoot: true,
    chest: (p, b) => {
      p.add('skin', trunk(b.her, 198));
      p.add('main', b.her ? '-36,38! -30,6! -19,3! -14,30 0,40 14,30 19,2! 30,5! 36,38! 41,58 35,86 28,122 44,170 47,206! 0,211 -47,206! -44,170 -28,122 -35,86 -41,58' : '-46,42! -34,7! -21,3! -16,34 0,46 16,34 21,2! 34,6! 46,42! 57,64 53,96 48,138 52,182 54,206! 0,211 -54,206! -52,182 -48,138 -53,96 -57,64');
      hoops(p, 'light', b.her, 84, 150, 28, 11);
    },
    sleeve: { to: 0 },
  },
  'prison clothes': {
    legs: 'trousers', legOf: 'light', hoops: 'dark',
    chest: (p, b) => { p.add('light', trunk(b.her, long(b, 212))); hoops(p, 'dark', b.her, 30, 206, 28, 14); p.add('dark', '-18,-7! 0,3 17,-8! 21,5 2,17 -20,8!'); },
    sleeve: { of: 'light', wide: [37, 36, 30], edge: 'second' },
  },
  spacesuit: {
    legs: 'boots', legOf: 'main', sockOf: 'light', shoeOf: 'light', boot: 0.8, bulk: 1.28, gloves: 'light',
    chest: (p, b) => {
      p.add('light', '-34,8! -80,14 -86,40 -84,120 -72,142! -30,140!'); p.add('main', trunk(false, long(b, 214), 5)); p.add('second', '-30,-10! 0,2 28,-12! 36,8 4,24 -36,10!');
      p.add('dark', '-26,46! 34,44! 36,96! -24,98!'); p.add('light', '-18,54! 0,54! 0,66! -18,66!', '-18,78! 28,76! 28,86! -18,88!').dots('light', 5.5, [13, 60], [26, 59]); belt(p, false, 'second', 146);
    },
    sleeve: { wide: [50, 46, 42], cuff: 'second' },
    hoops: 'second',
  },
  rags: {
    legs: 'bare', barefoot: true,
    chest: (p) => { p.add('main', trunk(true, 122)); p.add('skin', '-15,-6! 1,34! 16,-7! 6,0 -6,0'); p.line('second', '-10,8,3 10,10,3', '-4,18,3 8,20,3'); p.add('second', '-32,58! -10,54! -8,78! -30,80!'); },
    skirt: { long: 0.7, flare: [24, 44], folds: 'second', torn: true },
    over: (p, b, edge) => { p.at(b.chest, (q) => rope(q, { ...b, bent: true }, '#b39468')); p.add('second', panel(edge, 0.5, 0.68, 0.56, 0.86)); },
    sleeve: { to: 0.55, wide: [34, 33, 32], edge: 'second' },
    his: {
      legs: 'breeches', legOf: 'second', sockOf: 'skin', barefoot: true, torn: true,
      chest: (p) => { p.add('main', trunk(false, 142)); p.add('skin', '-16,-5! 2,44! 17,-6! 6,0 -6,0'); p.line('second', '-10,10,3 12,12,3', '-5,24,3 9,26,3'); p.add('second', '22,70! 44,66! 46,92! 24,94!'); },
      skirt: { long: 0.27, flare: [24, 28], folds: 'second', torn: true },
      over: (p, b) => p.at(b.chest, (q) => rope(q, { ...b, bent: true }, '#b39468')),
      sleeve: { to: 0.6, wide: [36, 35, 34], edge: 'second' },
    },
  },
  sari: {
    legs: 'bare', shoeOf: 'second',
    chest: (p) => { p.add('second', trunk(true, 122)); p.add('main', '-40,14! -20,-2! -4,2! 14,56 32,96! 28,128! 0,134 -28,128! -34,88 -42,52'); p.line(GOLD, '-3,2,6 14,54,6 33,98,6'); p.fold('second', '-20,6,2 -10,56,4 12,108,2', '-32,14,2 -26,64,4 -8,116,2'); },
    skirt: { long: 0.98, flare: [26, 50], folds: 'second' },
    over: (p, b, edge) => { p.add(GOLD, band(edge, 0.93, 0.985, 0, 4)); p.at(b.chest, (q) => q.add('main', '-42,16! -24,0! -18,14! -30,60 -36,130 -40,196! -74,190! -66,120 -56,60').add(GOLD, '-40,186! -74,180! -75,191! -41,197!')); },
    sleeve: { of: 'second', to: 0.34, wide: [33, 32, 31], edge: 'main' },
  },
  /** What people in some trades wear. */
  'sailor suit': {
    legs: 'wide', legOf: 'main',
    chest: (p, b) => { const y = long(b, 208); p.add('main', trunk(b.her, y)); p.add('light', '-14,-4! 3,62! 16,-5! 6,2 -4,2'); p.line('main', '-9,10,4 13,9,4', '-5,24,4 10,23,4', '-1,38,4 8,37,4'); p.add('light', '-17,-8! -42,2 -50,36! -24,42 4,72! -2,40 -10,14', '16,-9! 40,2 47,32! 26,40 4,72! 12,38 14,12'); p.line('main', '-43,30,2 -22,34,2 -4,54,2', '40,27,2 26,32,2 13,52,2'); p.add('dark', '-3,60! 11,60! 20,112! 8,102! -4,114!'); p.line('second', `${b.her ? -45 : -52},${y - 8},4 0,${y - 3},4 ${b.her ? 44 : 51},${y - 8},4`); },
    sleeve: { wide: [38, 38, 32], cuff: 'light' },
  },
  chaps: {
    legs: 'trousers', legOf: LEATHER,
    chest: (p, b) => { p.add('second', trunk(b.her, 198)); p.add('main', ...halves(b.her, 184, 66, -5)); belt(p, b.her, 'dark', b.her ? 150 : 180); const y = b.her ? 152 : 182; p.add(GOLD, `-6,${y}! 14,${y}! 14,${y + 22}! -6,${y + 22}!`, '-40,60! -36,70! -26,71! -33,78! -31,88! -40,82! -49,88! -47,78! -54,71! -44,70!'); p.add('#a8322d', '-22,-12! 0,-4 19,-14! 28,4 12,20! 4,46! -8,22! -28,8'); },
    over: (p, b) => b.legs.forEach((l) => { for (let t = 0.3; t < 0.92; t += 0.075) p.add(LEATHER, [knot(beside(l, t, -12 * b.build.thick), true), knot(beside(l, t + 0.055, -34 * b.build.thick), true), knot(beside(l, t + 0.08, -12 * b.build.thick), true)]); }),
    sleeve: { of: 'second', edge: 'main', cuff: 'second' },
  },
  'running kit': {
    legs: 'shorts', legOf: 'second', sockOf: 'light', boot: 0.84,
    chest: (p, b) => { p.add('skin', trunk(b.her, 120)); const w = b.her ? 45 : 54; p.add('main', `${-w + 8},40! -32,6! -19,2! -14,26 0,34 14,26 19,1! 32,5! ${w - 8},40! ${w - 2},62 ${b.her ? 30 : 49},126 ${w},204! 0,210 ${-w},204! ${b.her ? -30 : -49},126 ${-w + 2},62`); p.add('light', '-19,72! 25,70! 26,112! -18,114!'); p.line('dark', '-6,82,6 -5,104,6', '7,82,5 15,81,5 9,103,6'); },
    sleeve: { to: 0 },
  },
  tutu: {
    legs: 'bare', shoeOf: 'main',
    chest: (p) => {
      p.add('skin', trunk(true, 112)); p.add('main', '-43,40! -20,34 0,46 20,34 43,38! 35,86 27,122 44,170 42,194! 0,204 -42,194! -44,170 -27,122 -35,86'); p.line('main', '-30,8,6 -28,40,6', '30,8,6 28,40,6');
      p.add('light', '-26,112! -86,124 -132,164! -114,166 -106,186! -86,174 -72,198! -48,180 -30,204! -8,184 14,206! 34,184 54,200! 70,176 92,188! 102,166 126,168! 90,124 26,112!');
      p.add('main', '-26,112! -72,122 -106,152! -90,152 -82,168! -64,158 -50,176! -30,162 -14,182! 6,164 24,180! 40,160 60,172! 72,152 100,154! 72,122 26,112!'); p.add('light', '-29,109! 0,116 29,109! 30,117! 0,124 -30,117!');
    },
    sleeve: { to: 0 },
  },
  'skirt suit': {
    legs: 'bare',
    chest: (p, b) => { p.add('light', '-19,-4! 0,2 17,-6! 24,20 10,92! -16,24'); p.add('main', ...halves(b.her, 172, 92, 1)); p.add('second', '-17,-5! -30,4 -26,34! -20,36! 6,94! -2,50 -10,14', '16,-6! 30,2 27,32! 22,35! 10,94! 14,48 13,12'); p.dots('dark', 4.5, [9, 108], [10, 126]); },
    skirt: { long: 0.55, flare: [20, 17], folds: 'second', slit: true },
    sleeve: { wide: [35, 32, 24], cuff: 'light' },
  },
  /** With two rows of gold buttons. */
  'captain’s coat': {
    legs: 'trousers', legOf: 'dark',
    chest: (p, b) => { shirt(p, 'dark'); p.add('main', ...halves(b.her, b.her ? 134 : 156, 66, 3)); p.add('second', '-18,-5! -36,6 -32,34! -24,36! 6,72! -2,40 -10,14', '17,-6! 36,4 34,32! 26,35! 8,72! 14,38 14,12'); p.dots(GOLD, 5, ...[84, 106, 128].flatMap((y): Point[] => [[-15, y], [27, y - 1]])); },
    skirt: { long: 0.42, flare: [30, 40], folds: 'second', slit: true },
    over: (p, b) => p.at(b.chest, (q) => q.dots(GOLD, 5, ...[152, 176].flatMap((y): Point[] => [[-15, y], [27, y - 1]]))),
    sleeve: { wide: [38, 36, 30], cuff: GOLD },
  },
  'flying jacket': {
    legs: 'boots', legOf: 'second',
    chest: (p, b) => { const y = long(b, 196); p.add('main', trunk(b.her, y, 3)); p.line('dark', `5,40,3 7,120,3 6,${y},3`); p.add('light', '-20,-14! -44,-6 -48,22 -28,38 -8,44! -2,22 2,44! 26,38 44,18 38,-8 18,-16! 8,2 -10,4'); belt(p, b.her, 'dark', y - 18); p.line('second', '-34,120,4 -18,146,4', '26,146,4 40,120,4'); },
    sleeve: { wide: [42, 39, 31], cuff: 'dark' },
  },
  /** Bare to the hips. */
  bare: {
    legs: 'shorts', sockOf: 'skin', barefoot: true,
    chest: (p, b) => { p.add('skin', trunk(b.her, 198)); p.add('main', '-49,176! 0,184 50,176! 53,206! 0,212 -53,206!'); },
    sleeve: { to: 0 },
  },
} satisfies Record<string, Outfit>;
export type OutfitName = keyof typeof OUTFITS;

const off = ([x, y]: Point, deg: number, far: number): Point => [x + Math.cos((deg * Math.PI) / 180) * far, y - Math.sin((deg * Math.PI) / 180) * far];
/** A spot on a leg, `t` of the way down, `far` in front of it or (less than 0) behind it. */
function beside({ hip, knee, ankle, bend }: Leg, t: number, far: number): Point {
  const [a, b, f] = t < 0.5 ? [hip, knee, t * 2] : [knee, ankle, t * 2 - 1];
  // Round the knee it doesn't jump from one side of the bend to the other.
  const deg = t < 0.42 ? bend[0] : t > 0.58 ? bend[1] : bend[0] + ((bend[1] - bend[0]) * (t - 0.42)) / 0.16;
  return off([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f], deg, far);
}

/** What hangs down from the waist, over both legs, however they are bent. */
export function skirtOf(b: Body, { long: down, flare: [top, hem], torn }: Skirt): { shape: Knot[]; edge: (t: number, across: number) => Point } {
  const { chest, her, build } = b;
  const k = build.thick;
  const onChest = ([x, y]: Point): Point => { const a = ((chest.rot ?? 0) * Math.PI) / 180; const u = x * (chest.wide ?? 1); return [chest.x! + u * Math.cos(a) - y * Math.sin(a), chest.y! + u * Math.sin(a) + y * Math.cos(a)]; };
  const [waist, half] = her ? [118, 27] : [136, 48];
  const [back, front] = [...b.legs].sort((p, q) => p.bend[0] + p.bend[1] * 0.6 - q.bend[0] - q.bend[1] * 0.6);
  const ground = Math.max(...b.legs.flatMap((l) => [l.ankle[1] + 14, l.knee[1] + 21]));
  const sat = front.bend[0] > 50;
  const kneels = !b.pose.seat && b.legs.some((l) => l.bend[0] - l.bend[1] > 60 && l.knee[1] + 21 > ground - 12);
  const wide = (t: number) => (sat ? 24 + (hem * 0.55 - 14) * (t / down) ** 2 : top + (hem - top) * (t / down)) * k;
  const between = (a: Point, c: Point, s: number, sag = 0): Point => [a[0] + (c[0] - a[0]) * s, a[1] + (c[1] - a[1]) * s + sag];
  const steps = [0.22, 0.45, 0.6, 0.8, 1].map((t) => t * down);
  const waistAt: [Point, Point] = [onChest([-half - 1, waist]), onChest([half + 1, waist])];
  const hips: [Point, Point] = [onChest([-Math.max(her ? 45 : 52, top + 14), 188]), sat && !b.pose.seat && back.bend[0] > 50 ? onChest([half + 2, waist + 14]) : onChest([Math.max(her ? 45 : 52, top + 14), sat ? 172 : 188])];
  const rows = (): [Point, Point][] => {
    if (down > 0.7 && kneels) {
      // A long one lies on the ground round whoever kneels.
      const seat = beside(back, 0.2, -wide(0.2) * 0.9);
      const heel: Point = [Math.min(back.ankle[0] + 16, back.knee[0] - 30), ground];
      const knee: Point = [front.knee[0] + 27 * k, front.knee[1] - (sat ? 13 : 24)];
      const toe: Point = sat ? [front.ankle[0] + (18 + hem * 0.12) * k, ground - 4] : [front.knee[0] + (28 + hem * 0.16) * k, ground];
      const over = beside(front, 0.24, wide(0.2));
      return [[seat, over], [between(seat, heel, 0.3, 12), between(over, knee, 0.66, sat ? -8 : 0)], [between(seat, heel, 0.55, 18), knee], [between(seat, heel, 0.8, 13), between(knee, toe, 0.5)], [heel, toe]];
    }
    if (sat && !kneels && back.bend[0] > 50) {
      // Over the lap; a long one hangs down from the knees, a short one just over them.
      const chair = b.pose.seat !== undefined;
      const [ahead, behind] = [Math.max(front.knee[0], back.knee[0]), Math.min(back.knee[0], back.ankle[0])];
      const knee: Point = [ahead + 26 * k, Math.min(front.knee[1], back.knee[1]) + (down < 0.7 ? 6 : 0)];
      const higher = front.knee[1] < back.knee[1] ? front : back;
      const [lap, bend] = [beside(higher, 0.2, (down < 0.7 ? 26 : 30) * k), beside(higher, 0.43, (down < 0.7 ? 26 : 31) * k)];
      if (down < 0.7) {
        const toe = beside(front.knee[0] > back.knee[0] ? front : back, Math.max(0.55, down), 27 * k);
        const seat = chair ? beside(back, 0.05, -27 * k) : hips[0];
        const heel: Point = chair ? [back.knee[0] - 34 * k, toe[1] + 14 * k] : back.bend[1] > 0 ? [back.knee[0] * 0.5, ground - 3] : [back.knee[0] * 0.62, Math.min(ground - 8, back.knee[1] + 62 * k)];
        const low = chair ? 0 : 16 * k;
        return [[seat, lap], [between(seat, heel, 0.3, low), between(lap, bend, 0.55)], [between(seat, heel, 0.55, low), bend], [between(seat, heel, 0.8, low * 0.6), knee], [heel, toe]];
      }
      const low = chair ? Math.max(front.ankle[1], back.ankle[1]) - (0.99 - down) * 150 : ground;
      const toe: Point = [Math.max(front.ankle[0] + (12 + hem * 0.18) * k, back.ankle[0] + (12 + hem * 0.18) * k, ahead + 16 * k), low];
      const under = chair ? beside(back, 0.16, -26 * k) : hips[0];
      const heel: Point = chair ? [behind - (22 + hem * 0.3) * k, low + 4] : [Math.min(back.hip[0] - 34 * k, back.ankle[0] - 40 * k), low];
      const hollow: Point = chair ? [heel[0] + 12 * k, back.knee[1] + 34 * k] : between(under, heel, 0.5, 6);
      return [[chair ? under : between(under, heel, 0.16), lap], [chair ? between(under, hollow, 0.62, -5) : between(under, heel, 0.32, 4), bend], [hollow, knee], [between(hollow, heel, 0.5), between(knee, toe, 0.5)], [heel, toe]];
    }
    if (down > 0.7 && front.bend[0] > 70) {
      // One foot up on a step.
      const toe: Point = [front.knee[0] + (4 + hem * 0.1) * k, ground - 6];
      const knee: Point = [front.knee[0] + 26 * k, front.knee[1] + 8];
      const heel = beside(back, down, -wide(down));
      const rear = steps.map((t) => beside(back, t, -wide(t)));
      return [[rear[0], beside(front, 0.2, 24 * k)], [rear[1], beside(front, 0.43, 24 * k)], [rear[2], knee], [rear[3], between(knee, toe, 0.5)], [heel, toe]];
    }
    if (kneels && sat) {
      // A short one lies over the knee in front and hangs down a little from it.
      const [x, y] = front.knee;
      const fall: Point[] = [beside(front, 0.2, 30 * k), beside(front, 0.36, 30 * k), [x + 8 * k, y - 27 * k], [x + 23 * k, y - 4 * k], [x + 20 * k, y + (24 + down * 40) * k]];
      return steps.map((t, n) => [beside(back, Math.min(t, 0.5), -Math.max(31 * k, wide(t))), fall[n]]);
    }
    // What is long doesn't go up with the foot of whoever runs.
    const kicked = down > 0.7 && back.bend[0] - back.bend[1] > 24;
    const soft = back.bend[0] - 26;
    const rear: Leg = kicked ? { ...back, bend: [back.bend[0], soft], ankle: off(back.knee, soft - 90, build.shin * 0.92) } : back;
    return steps.map((t) => {
      // Whoever kneels has it over the knee: it doesn't follow the lower leg back.
      const to = front.bend[0] - front.bend[1] > 60 ? Math.min(t, 0.5) : t;
      return [beside(rear, t, -wide(t) * (sat ? 0.8 : 1)), beside(front, to, wide(t) * (to < t ? 1.1 : 1))];
    });
  };
  const all = [waistAt, hips, ...rows()];
  const last = all.at(-1)!;
  const [hx, hy] = [(last[0][0] + last[1][0]) / 2, (last[0][1] + last[1][1]) / 2];
  const [dx, dy] = [last[1][0] - last[0][0], last[1][1] - last[0][1]];
  const wideHem = Math.hypot(dx, dy) || 1;
  const sag = Math.min(12, wideHem * 0.06);
  const shape = [
    knot(all[0][0], true), ...all.slice(1, -1).map(([r]) => knot(r)), knot(last[0], true),
    ...(torn
      ? Array.from({ length: 9 }, (_, n) => { const [t, deep] = [(n + 1) / 10, n % 2 ? 5 : -(15 + ((n * 7) % 11))]; return knot([last[0][0] + dx * t - (dy / wideHem) * deep, last[0][1] + dy * t + (dx / wideHem) * deep], true); })
      : [knot([hx - (dy / wideHem) * sag, hy + (dx / wideHem) * sag])]),
    knot(last[1], true), ...all.slice(1, -1).reverse().map(([, f]) => knot(f)), knot(all[0][1], true),
  ];
  const edge = (t: number, across: number): Point => {
    const at = Math.max(0, Math.min(1, t)) * (all.length - 1);
    const n = Math.min(all.length - 2, Math.floor(at));
    const f = at - n;
    const mix = (a: Point, c: Point, s: number): Point => [a[0] + (c[0] - a[0]) * s, a[1] + (c[1] - a[1]) * s];
    const [r, q] = [mix(all[n][0], all[n + 1][0], f), mix(all[n][1], all[n + 1][1], f)];
    return mix(r, q, across);
  };
  return { shape, edge };
}

const scaled = (w: [number, number, number], k: number): [number, number, number] => [w[0] * k, w[1] * k, w[2] * k];

const hisOwn = (b: { her: boolean }, o: Outfit): Outfit => (!b.her && o.his) || o;
/** Something somebody has on or is that changes what the clothes look like: bare feet, a belly, the legs of a goat. */
export type Change = (o: Outfit) => Outfit;
export const wornBy = (her: boolean, o: Outfit, changes: (Change | undefined)[]): Outfit => changes.reduce<Outfit>((all, change) => change?.(all) ?? all, { ...hisOwn({ her }, o), his: undefined });
/** Where a foot is, whatever it looks like: 0,0 is the ankle and 15 the ground. */
export const footAt = (p: Pen, it: Leg, size: number, draw: (q: Pen) => void) => void p.at({ x: it.ankle[0], y: it.ankle[1], rot: it.bend[1] > 60 ? -it.bend[1] : footOf(it), size }, draw);
/** Bands round an arm or a leg. */
const round = (p: Pen, of: Paper, make: (from: number, to: number) => Joint[], at: number[], wide: number) => at.forEach((t) => p.add(of, limb(make(t, t + wide), 'both')));

export function leg(p: Pen, b: Body, n: 0 | 1, asked: Outfit): void {
  const o = hisOwn(b, asked);
  if (o.legAs) return o.legAs(p, b, n);
  const [it, k] = [b.legs[n], b.build.thick];
  const cloth = (n ? o.farLegOf : undefined) ?? o.legOf ?? (o.legs === 'bare' ? 'skin' : 'dark');
  const size = 0.94 * (b.build.head > 1.2 ? 1.12 : b.her ? 0.9 : 1);
  const from = scaled([54, 45, 30], k * (o.bulk ?? 1));
  const boots = o.legs === 'boots';
  const shod = () => o.foot ? footAt(p, it, size, (q) => o.foot!(q, n)) : shoe(p, it, { size, of: o.shoeOf ?? 'dark', high: boots ? 12 : 0, bare: o.barefoot });
  if (o.legs === 'bare') {
    p.add(o.legOf === 'dark' ? 'dark' : cloth, limb(legLimb(it, scaled([44, 33, 20], k * 1.1)), 'both'));
    shod();
    return;
  }
  if (o.legs === 'trousers' || o.legs === 'wide') {
    shod();
    p.add(cloth, limb(legLimb(it, o.legs === 'wide' ? scaled([60, 56, 62], k) : from, 0.985), 'both'));
    if (o.legs === 'wide' && !n) p.fold('second', [0.16, 0.45, 0.7, 0.96].map((t, i): Joint => [...beside(it, t, 12 * k), 1.5 + i]));
    if (o.hoops) round(p, o.hoops, (a, c) => legLimb(it, scaled(from, 1.01), c, a), [0.08, 0.2, 0.32, 0.44, 0.56, 0.68, 0.8, 0.92], 0.055);
    return;
  }
  const sock = o.sockOf ?? (boots ? 'dark' : 'light');
  if (o.legs === 'shorts') p.add('skin', limb(legLimb(it, scaled([44, 34, 24], k)), 'both'));
  p.add(sock, limb(legLimb(it, boots ? scaled([46, 40, 32], k * (o.bulk ?? 1)) : scaled([44, 34, 25], k), 1, o.boot ?? (o.legs === 'shorts' ? 0.74 : 0.55)), 'both'));
  shod();
  const to = o.legs === 'shorts' ? 0.42 : o.boot ? o.boot + 0.03 : 0.6;
  p.add(cloth, limb(legLimb(it, o.legs === 'shorts' ? scaled([60, 60, 60], k) : from, to), 'both'));
  if (o.hoops) round(p, o.hoops, (a, c) => legLimb(it, scaled(from, 1.03), c, a), [0.42, o.boot ?? 0.55], 0.05);
  if (o.torn) for (const [a, c] of [[-20, -8], [-9, 5], [4, 19]]) p.add(cloth, [knot(beside(it, 0.58, a * k), true), knot(beside(it, 0.66 + (c % 3) * 0.02, ((a + c) / 2) * k), true), knot(beside(it, 0.58, c * k), true)]);
}

export function sleeve(p: Pen, b: Body, it: Arm, asked: Outfit, near: boolean): void {
  const o = hisOwn(b, asked);
  if (o.armAs) return o.armAs(p, b, it, near);
  const s = o.sleeve ?? {};
  const [k, to] = [b.build.thick * (near ? 1 : 0.95), s.to ?? 1];
  const wide = scaled(s.wide ?? SLEEVE, k);
  if (to < 1) p.add('skin', limb(armLimb(it, scaled([28, 24, 17], k), 1, 0), 'end'));
  if (!to) return o.plate?.(p, b, it, near);
  const cloth = limb(armLimb(it, wide, to), 'end');
  // A thin lighter edge parts it from the coat.
  if (near) p.at({ x: 4, y: 1 }, (q) => q.add(s.edge ?? 'second', cloth));
  p.add((near ? undefined : s.far) ?? s.of ?? 'main', cloth);
  if (o.hoops) round(p, o.hoops, (a, c) => armLimb(it, wide, c, a), o.bulk ? [0.46] : [0.1, 0.26, 0.42, 0.58, 0.74, 0.9], o.bulk ? 0.07 : 0.08);
  if (s.cuff) p.add(s.cuff, limb(armLimb(it, wide.map((w) => w + 3) as [number, number, number], to, Math.max(0, to - 0.06)), 'both'));
  o.plate?.(p, b, it, near);
}
export const wristHand = (p: Pen, b: Body, it: Arm, near: boolean, kind = b.pose.hands?.[near ? 0 : 1] ?? 'open', of?: Paper) => hand(p, it.wrist, it.bend[1], kind, b.build.head > 1.2 ? 0.95 : b.her ? 0.84 : 1, of);

/** What lies over the chest and the hips follows the body: whoever is stout has a belly in it, and whoever sits on their heels a round behind. */
function follow(p: Pen, { chest, build, her, legs, pose }: Body, from: number, skirt: boolean, belly = 0): void {
  const much = Math.max(0, build.stout - 0.15);
  const low = !skirt && !pose.seat && Math.min(legs[0].bend[0], legs[1].bend[0]) > 80;
  if (!much && !low && !belly) return;
  const [c, s] = [Math.cos(((chest.rot ?? 0) * Math.PI) / 180), Math.sin(((chest.rot ?? 0) * Math.PI) / 180)];
  const w = chest.wide ?? 1;
  const soft = (t: number) => { const f = Math.max(0, Math.min(1, t)); return f * f * (3 - 2 * f); };
  const [front, rear] = her ? [25, 14] : [38, 7];
  const push = ([x, y]: readonly [number, number]): readonly [number, number] => {
    const [dx, dy] = [x - chest.x!, y - chest.y!];
    const [u, v] = [(dx * c + dy * s) / w, dy * c - dx * s];
    const bump = v < 140 ? soft((v - 24) / 116) : 1 - 0.85 * soft((v - 140) / 130);
    const out = much * bump * (u > -8 ? front * soft((u + 8) / 58) : -rear * soft((-u - 8) / 40)) + (low && u < 0 ? 20 * soft((v - 110) / 110) * soft(-u / 50) : 0);
    // It begins under the breast and is roundest just below the waist.
    if (belly && u > -10) { const round = v < 152 ? soft((v - 42) / 110) : 1 - soft((v - 152) / 140); return [x + belly * 44 * round * soft((u + 10) / 34) * c + out * c, y + belly * 44 * round * soft((u + 10) / 34) * s + out * s]; }
    const up = low && u < 0 ? -12 * soft((v - 120) / 90) * soft(-u / 50) : 0;
    return [x + out * c - up * s, y + out * s + up * c];
  };
  p.pieces = p.pieces.map((q, n) => (n < from ? q : { ...q, ring: q.ring.map(push), holes: q.holes?.map((h) => h.map(push)) }));
}

export function torso(p: Pen, b: Body, asked: Outfit): (t: number, across: number) => Point {
  const o = hisOwn(b, asked);
  const hidden = b.pose.seat === 'bed' || b.pose.seat === 'sea'; // the blanket or the water is over it
  const skirt = hidden ? undefined : o.skirt;
  const before = p.pieces.length;
  let edge: Edge = () => [0, 0];
  const creases = ({ slit, folds = 'second', flare }: Skirt, at: number[]) => {
    for (const f of folds ? at : [])
      p.fold(folds || 'second', [0.18, 0.4, 0.6, 0.8, 1].map((t): Joint => {
        const [a, c] = [edge(t, 0), edge(t, 1)];
        return [...edge(t, 0.5 + (f - 0.5) * (0.55 + 0.45 * t)), slit ? 1 + 5 * t : 1 + Math.min((flare[1] / 4) * t ** 1.6, Math.hypot(a[0] - c[0], a[1] - c[1]) * 0.15)];
      }));
  };
  if (skirt) {
    const { shape, edge: e } = skirtOf(b, skirt);
    edge = e;
    p.add(skirt.of ?? 'main', shape);
    if (!skirt.slit) creases(skirt, b.build.high < 0.8 || b.her ? [0.24, 0.5, 0.76] : [0.3, 0.68]);
  }
  p.at(b.chest, (q) => o.chest(q, b));
  if (skirt?.slit) creases(skirt, [0.62]); // on the same paper as the lapels
  if (!hidden) o.over?.(p, b, edge);
  follow(p, b, before, !!skirt, o.belly);
  return edge;
}
export type { Shape };
