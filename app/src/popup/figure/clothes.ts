/** Clothes: how the back, the arms and the legs are dressed. They follow the body, so they fit in every pose. */
import { armLimb, hand, legLimb, shoe, type Arm, type Body, type Leg, type Point } from './body';
import { limb, type Joint, type Knot, type Paper, type Pen, type Shape } from './shape';

export interface Skirt {
  /** How far down the leg: 0.5 is the knee, 1 the ankle. */
  long: number;
  /** How far it stands off the legs, at the hips and at the hem. */
  flare: [number, number];
  of?: Paper;
  folds?: Paper;
  /** Open at the front: a coat. */
  slit?: boolean;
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
  sleeve?: { of?: Paper; to?: number; wide?: [number, number, number]; cuff?: Paper; edge?: Paper };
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
    chest: (p, b) => { p.add('light', trunk(b.her, 200)); p.fold('second', '4,14,2 6,110,3 4,198,2'); p.add('light', '-20,-4! 0,8 20,-6! 28,12 12,26! 2,12! -12,26! -26,12'); belt(p, b.her, 'dark', b.her ? 118 : 184); },
    sleeve: { of: 'light', cuff: 'light', edge: 'second' },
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
  },
  apron: {
    legs: 'bare', legOf: 'dark',
    chest: (p) => { p.add('main', trunk(true, 122)); p.add('light', '-24,34! 26,32! 26,120! -26,120!', '-15,-7! 0,2 16,-8! 26,8 2,20 -24,9!'); p.line('light', '-28,10,7 -22,40,7', '30,9,7 24,40,7'); },
    skirt: { long: 0.94, flare: [28, 60], folds: 'second' },
    over: (p, b, edge) => { p.add('light', [...[0.02, 0.4, 0.8].map((t, n) => { const [x, y] = edge(t, 0.3); return { x, y, corner: n !== 1 }; }), ...[0.8, 0.4, 0.02].map((t, n) => { const [x, y] = edge(t, 0.97); return { x, y, corner: n !== 1 }; })]); p.at(b.chest, (q) => q.add('light', '-28,114! 0,121 28,114! 29,127! 0,134 -29,127!')); },
    sleeve: { wide: [34, 30, 22], cuff: 'light' },
  },
  'white coat': {
    legs: 'trousers', legOf: 'dark',
    chest: (p, b) => { p.add('main', '-20,-2! -10,-6 16,-4! 24,26 18,80 8,122! -6,70 -20,24'); p.add('dark', '1,10! 11,10! 14,20! 16,70 7,96! -1,70 4,19!'); p.add('light', ...halves(b.her, 158, 100, 2)); p.line('second', '-16,6,3 -10,40,3 6,96,3', '20,6,3 20,44,3 9,96,3', '22,146,3 46,144,3'); },
    skirt: { long: 0.5, flare: [28, 34], of: 'light', folds: 'second', slit: true },
    sleeve: { of: 'light', edge: 'second' },
  },
  dungarees: {
    legs: 'trousers',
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
export function skirtOf(b: Body, { long: down, flare: [top, hem] }: Skirt): { shape: Knot[]; edge: (t: number, across: number) => Point } {
  const { chest, her, build } = b;
  const k = build.thick;
  const onChest = ([x, y]: Point): Point => { const a = ((chest.rot ?? 0) * Math.PI) / 180; const u = x * (chest.wide ?? 1); return [chest.x! + u * Math.cos(a) - y * Math.sin(a), chest.y! + u * Math.sin(a) + y * Math.cos(a)]; };
  const [waist, half] = her ? [118, 27] : [136, 48];
  const [back, front] = [...b.legs].sort((p, q) => p.bend[0] + p.bend[1] * 0.6 - q.bend[0] - q.bend[1] * 0.6);
  // Whoever kneels has it in folds on the ground: it doesn't follow the lower leg back.
  const knelt = (l: Leg) => l.bend[0] - l.bend[1] > 60;
  const sat = front.bend[0] > 50;
  const wide = (t: number) => (sat ? 24 + (hem * 0.55 - 14) * (t / down) ** 2 : top + (hem - top) * (t / down)) * k;
  const steps = [0.22, 0.45, 0.6, 0.8, 1].map((t) => t * down);
  const rows = steps.map((t): [Point, Point] => {
    const to = knelt(front) ? Math.min(t, 0.5) : t;
    const f = beside(front, to, wide(t) * (knelt(front) && t > 0.5 ? 1.1 : 1));
    const r = beside(back, t, -wide(t) * (sat ? 0.8 : 1));
    return [r, f];
  });
  const waistAt: [Point, Point] = [onChest([-half - 1, waist]), onChest([half + 1, waist])];
  const hips: [Point, Point] = [onChest([-Math.max(her ? 45 : 52, top + 14), 188]), onChest([Math.max(her ? 45 : 52, top + 14), sat ? 172 : 188])];
  const all = [waistAt, hips, ...rows];
  const last = all.at(-1)!;
  const [hx, hy] = [(last[0][0] + last[1][0]) / 2, (last[0][1] + last[1][1]) / 2];
  const [dx, dy] = [last[1][0] - last[0][0], last[1][1] - last[0][1]];
  const wideHem = Math.hypot(dx, dy) || 1;
  const sag = Math.min(12, wideHem * 0.06);
  const shape = [
    knot(all[0][0], true), ...all.slice(1, -1).map(([r]) => knot(r)), knot(last[0], true),
    knot([hx - (dy / wideHem) * sag, hy + (dx / wideHem) * sag]),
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

export function leg(p: Pen, b: Body, n: 0 | 1, o: Outfit): void {
  const [it, k] = [b.legs[n], b.build.thick];
  const cloth = o.legOf ?? (o.legs === 'bare' ? 'skin' : 'dark');
  const size = 0.94 * (b.build.head > 1.2 ? 1.12 : b.her ? 0.9 : 1);
  const from = [54, 45, 30].map((w) => w * k) as [number, number, number];
  const boots = o.legs === 'boots';
  const shod = () => shoe(p, it, { size, of: o.shoeOf ?? 'dark', high: boots ? 12 : 0, bare: o.barefoot });
  if (o.legs === 'bare') {
    p.add(o.legOf === 'dark' ? 'dark' : cloth, limb(legLimb(it, scaled([44, 33, 20], k * 1.1)), 'both'));
    shod();
    return;
  }
  if (o.legs === 'trousers' || o.legs === 'wide') {
    shod();
    p.add(cloth, limb(legLimb(it, o.legs === 'wide' ? scaled([60, 56, 62], k) : from, 0.985), 'both'));
    return;
  }
  const sock = o.sockOf ?? (boots ? 'dark' : 'light');
  if (o.legs === 'shorts') p.add('skin', limb(legLimb(it, scaled([44, 34, 24], k)), 'both'));
  p.add(boots ? 'dark' : sock, limb(legLimb(it, boots ? scaled([46, 40, 32], k) : scaled([44, 34, 25], k), 1, o.legs === 'shorts' ? 0.74 : 0.55), 'both'));
  shod();
  p.add(cloth, limb(legLimb(it, o.legs === 'shorts' ? scaled([60, 60, 60], k) : from, o.legs === 'shorts' ? 0.42 : 0.6), 'both'));
}

export function sleeve(p: Pen, b: Body, it: Arm, o: Outfit, near: boolean): void {
  const s = o.sleeve ?? {};
  const [k, to] = [b.build.thick * (near ? 1 : 0.95), s.to ?? 1];
  const wide = scaled(s.wide ?? SLEEVE, k);
  if (to < 1) p.add('skin', limb(armLimb(it, scaled([28, 24, 17], k), 1, 0), 'end'));
  if (!to) return;
  const cloth = limb(armLimb(it, wide, to), 'end');
  // A thin lighter edge parts it from the coat.
  if (near) p.at({ x: 4, y: 1 }, (q) => q.add(s.edge ?? 'second', cloth));
  p.add(s.of ?? 'main', cloth);
  if (s.cuff) p.add(s.cuff, limb(armLimb(it, wide.map((w) => w + 3) as [number, number, number], to, Math.max(0, to - 0.06)), 'both'));
}
export const wristHand = (p: Pen, b: Body, it: Arm, near: boolean, kind = b.pose.hands?.[near ? 0 : 1] ?? 'open') => hand(p, it.wrist, it.bend[1], kind, b.build.head > 1.2 ? 0.95 : b.her ? 0.84 : 1);

export function torso(p: Pen, b: Body, o: Outfit): (t: number, across: number) => Point {
  let edge: (t: number, across: number) => Point = () => [0, 0];
  if (o.skirt) {
    const { shape, edge: e } = skirtOf(b, o.skirt);
    edge = e;
    p.add(o.skirt.of ?? 'main', shape);
    const rows = [0.18, 0.4, 0.6, 0.8, 1];
    const folds = o.skirt.slit ? [0.62] : b.build.high < 0.8 || b.her ? [0.24, 0.5, 0.76] : [0.3, 0.68];
    for (const f of folds) p.fold(o.skirt.folds ?? 'second', rows.map((t): Joint => [...edge(t, 0.5 + (f - 0.5) * (0.55 + 0.45 * t)), o.skirt!.slit ? 1 + 5 * t : 1 + (o.skirt!.flare[1] / 4) * t ** 1.6]));
  }
  p.at(b.chest, (q) => o.chest(q, b));
  o.over?.(p, b, edge);
  return edge;
}
export type { Shape };
