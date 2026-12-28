/** Clothes: how the back, the arms and the legs are dressed. They follow the body, so they fit in every pose. */
import { armLimb, beyond, footOf, hand, legLimb, shoe, type Arm, type Body, type Leg, type Point } from './body';
import { dim, limb, lit, rail, shady, type Joint, type Knot, type Paper, type Pen, type Shape } from './shape';

/** What is printed on the cloth. */
export type Print = 'check' | 'dots' | 'stripes' | 'border';
export interface Skirt {
  /** How far down the leg: 0.5 is the knee, 1 the ankle. */
  long: number;
  /** How far it stands off the legs, at the hips and at the hem. */
  flare: [number, number];
  of?: Paper;
  /** In which paper the folds are, if that isn't the same one in the shadow. */
  folds?: Paper | false;
  /** Open at the front: a coat. */
  slit?: boolean;
  /** The hem in tatters. */
  torn?: boolean;
  print?: Print;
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
  /** `far`: the other arm in another paper; `edge`: a narrow band at the end of it. */
  sleeve?: { of?: Paper; far?: Paper; to?: number; wide?: [number, number, number]; cuff?: Paper; edge?: Paper; /** null: plain, whatever the rest is. */ print?: Print | null };
  /** On top of a sleeve: a shoulder plate, or what hangs from it. */
  plate?: (p: Pen, b: Body, arm: Arm, near: boolean) => void;
  gloves?: Paper;
  /** Its sleeves aren't rolled up for anything. */
  buttoned?: boolean;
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
  /** Which patterns this cloth comes in: with some people it is plain. */
  prints?: Print[];
  /** Made for a woman's waist: on a man it is let out. */
  waisted?: boolean;
  /** What a man has on by that name, if it is something else. */
  his?: Outfit;
}

/** One side of the chest from the neck down to the hem: behind, and in front. */
const HIS: [Point[], Point[]] = [
  [[14, -1], [30, 6], [50, 12], [62, 27], [62, 52], [55, 94], [47, 134], [52, 182]],
  [[14, -1], [30, 6], [49, 12], [60, 27], [61, 54], [57, 94], [50, 134], [53, 182]],
];
const HERS: [Point[], Point[]] = [
  [[12, -1], [25, 6], [40, 12], [47, 26], [43, 52], [35, 86], [28, 118], [46, 170]],
  [[12, -1], [25, 6], [39, 12], [46, 26], [49, 50], [42, 78], [29, 116], [43, 170]],
];
const sideOf = (her: boolean, hem: number, out = 0, front = true): Point[] => {
  const all = (her ? HERS : HIS)[front ? 1 : 0];
  const last = all[all.length - 1];
  return [...all.filter(([, y]) => y < hem - 8).map(([x, y], n): Point => [x + (n > 1 ? out : 0), y]), hem > last[1] ? [last[0] + (hem - last[1]) * 0.2 + out, hem] : [edgeAt(her, hem, front) + out, hem]];
};
/** How far the cloth goes to that side, so far down. */
function edgeAt(her: boolean, y: number, front = true): number {
  const all = (her ? HERS : HIS)[front ? 1 : 0];
  const n = Math.max(1, Math.min(all.length - 1, all.findIndex((q) => q[1] >= y) < 0 ? all.length - 1 : all.findIndex((q) => q[1] >= y)));
  const [[a, b], [c, e]] = [all[n - 1], all[n]];
  return a + ((c - a) * (y - b)) / (e - b);
}
const knot = ([x, y]: Point, corner = false): Knot => ({ x, y, corner });
/** All of it, from the neck to the hem. */
export function trunk(her: boolean, hem = 204, out = 0): Knot[] {
  const right = sideOf(her, hem, out);
  const left = sideOf(her, hem, out, false).map(([x, y]): Point => [-x, y]);
  return [knot(left[0], true), ...left.slice(1, -1).map((k) => knot(k)), knot(left[left.length - 1], true), knot([0, hem + 5]), knot(right[right.length - 1], true), ...right.slice(1, -1).reverse().map((k) => knot(k)), knot(right[0], true)];
}
/** The two sides of an open coat; `open` is how far down one sees what is under it. */
export function halves(her: boolean, hem = 204, open = 118, out = 0): [Knot[], Knot[]] {
  const half = (s: 1 | -1): Knot[] => {
    const side = sideOf(her, hem, out, s > 0);
    const low = side[side.length - 1];
    return [knot([s * side[0][0], side[0][1]], true), ...side.slice(1, -1).map(([x, y]) => knot([s * x, y])), knot([s * low[0], low[1]], true), knot([s * 14 + 4, hem + 7]), knot([4 - s, hem + 8], true), knot([7 - s, open], true), knot([s * 13 + 1, open * 0.45])];
  };
  return [half(-1), half(1)];
}
/** Only so far up as the cloth goes. */
const below = (k: Knot[], top: number) => k.filter(({ y }) => y > top).map((q, n, all) => (n === 0 || n === all.length - 1 ? { ...q, corner: true } : q));
/** The side of the chest that lies in the shadow, from under the arm to the hem. */
export function shade(her: boolean, hem = 204, out = 0, deep = 0.36): Knot[] {
  const side = sideOf(her, hem, out).filter(([, y]) => y > 20);
  const low = side[side.length - 1];
  return [knot(side[0], true), ...side.slice(1, -1).map((k) => knot(k)), knot(low, true), knot([low[0] * (1 - deep), low[1] + 2.4], true), ...side.slice(1, -1).reverse().map(([x, y]) => knot([x * (1 - deep * Math.min(1, 0.45 + y / 130)), y]))];
}

const long = (b: Body, up: number, bent = 203) => (b.bent ? bent : up);
const waistOf = (b: Body) => (b.her ? 122 : 142);
/** A bodice, a shirt, a jersey: the cloth, what is printed on it, and its side in the shadow. */
export function bodice(p: Pen, b: Body, of: Paper, hem: number, out = 0, print: Print | null = b.print ?? null): void {
  p.add(of, trunk(b.her, hem, out));
  if (print) printed(p, b.her, print, of, hem);
  p.add(dim(of), shade(b.her, hem, out));
}
/** An open jacket, with its side in the shadow. */
export function jacket(p: Pen, b: Body, of: Paper, hem: number, open: number, out = 0): void {
  p.add(of, ...halves(b.her, hem, open, out)).add(dim(of), shade(b.her, hem, out, 0.3));
}
const inkOf = (of: Paper): Paper => (of.startsWith('light') ? 'main' : 'second');
function printed(p: Pen, her: boolean, print: Print, of: Paper, hem: number): void {
  const at = (f: number, y: number): Point => [f * edgeAt(her, y, f > 0), y];
  if (print === 'dots') {
    for (let y = 26, n = 0; y < hem - 6; y += 19, n++) p.dots(inkOf(of), 3.6, ...(n % 2 ? [-0.66, -0.22, 0.22, 0.66] : [-0.44, 0, 0.44]).map((f) => at(f, y)));
    return;
  }
  if (print === 'border') return;
  const rows = [14, 40, 70, 100, 130, 160, hem - 2].filter((y, n, all) => y < hem - 1 && (n === all.length - 1 || y < hem - 12));
  const down = (f: number, wide: number) => rows.map((y) => `${at(f, y).join()},${wide}`).join(' ');
  if (print === 'stripes') p.line(inkOf(of), ...[-0.75, -0.45, -0.15, 0.15, 0.45, 0.75].map((f) => down(f, 3.4)));
  else {
    p.line(lit(of), ...[-0.66, 0, 0.66].map((f) => down(f, 9)));
    hoops(p, lit(of), her, 34, hem - 12, 30, 8);
  }
}
const shirt = (p: Pen, tie?: Paper) => {
  p.add('light', '-19,-4! 17,-6! 24,26 18,80 8,126! -6,74 -20,24', '-19,-10! -7,-6 2,8! -9,20! -21,4', '17,-11! 9,-6 4,8! 15,19! 22,2');
  if (tie) p.add(tie, '-1,8! 11,7! 9,19! 13,80 7,106! -2,80 2,19!');
};
/** The collar of a shirt, in two points. */
const collar = (p: Pen, of: Paper = 'light', wide = 1) => p.at({ wide }, (q) => q.add(of, '-18,-10! -6,-5 3,9! -10,24! -25,6', '17,-11! 8,-5 3,9! 16,23! 26,4'));
/** Lapels with a notch, down to where the coat is closed. */
const lapels = (p: Pen, b: Body, of: Paper, open: number, wide = 1) => p.at({ wide: (b.her ? 0.8 : 1) * wide }, (q) => {
  q.add(of, `-15,-9! -30,2 -37,27! -27,30! -32,42! -12,${open * 0.8} 6,${open}! -3,${open * 0.62} -13,22`, `14,-10! 30,1 38,26! 29,30! 34,41! 20,${open * 0.8} 8,${open}! 12,${open * 0.62} 15,20`);
});
const buttons = (p: Pen, of: Paper, x: number, from: number, to: number, many = 4) => p.dots(of, 4.2, ...Array.from({ length: many }, (_, n): Point => [x + n * 0.6, from + (many > 1 ? ((to - from) * n) / (many - 1) : 0)]));
const belt = (p: Pen, her: boolean, of: Paper, y = her ? 115 : 137, buckle: Paper | false = of === 'dark' && GOLD) => {
  const [l, r] = [edgeAt(her, y + 8, false) + 1, edgeAt(her, y + 8) + 1];
  p.add(of, `${-l},${y}! 0,${y + 6} ${r},${y}! ${r + 0.6},${y + 15}! 0,${y + 21} ${-l - 0.6},${y + 15}!`);
  if (buckle) p.open(buckle, `-1,${y + 4}! 17,${y + 3}! 17,${y + 22}! -1,${y + 23}!`, `4,${y + 9}! 12,${y + 9}! 12,${y + 17}! 4,${y + 18}!`);
};

/** All round the chest, so many. */
function hoops(p: Pen, of: Paper, her: boolean, from: number, to: number, step: number, wide: number): void {
  const at = (y: number, front: boolean) => (front ? 1 : -1) * (Math.min(edgeAt(her, y, front), 60) - 0.6);
  for (let y = from; y < to; y += step) p.add(of, [knot([at(y, false), y], true), knot([0, y + 5]), knot([at(y, true), y], true), knot([at(y + wide, true), y + wide], true), knot([0, y + wide + 5]), knot([at(y + wide, false), y + wide], true)]);
}
type Edge = (t: number, across: number) => Point;
/** A band all along the hem; `wave` for fur. */
const band = (edge: Edge, from: number, to: number, wave = 0, many = 8): Knot[] => {
  const row = (t: number, s: number) => Array.from({ length: many + 1 }, (_, n) => knot(edge(t + (n % 2 ? s * wave : 0), n / many), n === 0 || n === many));
  return [...row(from, -1), ...row(to, 1).reverse()];
};
/** Down the front of a skirt, from so far to so far across. */
const panel = (edge: Edge, from: number, to: number, a: number, c: number, top = [a, c]): Knot[] => {
  const ts = [0, 0.3, 0.65, 1].map((f) => [from + (to - from) * f, f] as const);
  return [...ts.map(([t, f], n) => knot(edge(t, top[0] + (a - top[0]) * f), n === 0 || n === 3)), ...ts.map(([t, f], n) => knot(edge(t, top[1] + (c - top[1]) * f), n === 0 || n === 3)).reverse()];
};
const GOLD: Paper = '#d3a13a';
const LEATHER: Paper = '#6b452c';
const rope = (p: Pen, b: Body, of: Paper) => {
  const y = b.her ? 117 : 139;
  const [l, r] = [edgeAt(b.her, y, false), edgeAt(b.her, y)];
  p.line(of, `${-l},${y},7 0,${y + 7},7 ${r},${y},7`);
  if (!b.bent) p.line(of, `14,${y + 6},6 20,${y + 60},5 17,${y + 112},5`, `10,${y + 6},6 9,${y + 50},5 5,${y + 84},5`).dots(of, 6.5, [17, y + 112], [5, y + 84]);
};

/** The measures of a sleeve, before somebody is thin or stout. */
const SLEEVE: [number, number, number] = [37, 30, 23];

export const OUTFITS = {
  suit: {
    legs: 'trousers',
    chest: (p, b) => {
      const hem = long(b, 222);
      shirt(p, 'dark');
      jacket(p, b, 'main', hem, 112);
      lapels(p, b, 'main+', 112);
      p.at({ wide: b.her ? 0.8 : 1 }, (q) => { q.add('light', '27,56! 33,47! 37,55! 43,46! 47,55!').add('main+', '26,55! 48,53! 48,59! 26,61!', '20,152! 47,149! 48,161! 21,164!'); buttons(q, 'dark', 10, 124, 148, 2); });
    },
    sleeve: { cuff: 'light' },
  },
  shirt: {
    legs: 'trousers', prints: ['check', 'stripes'],
    chest: (p, b) => {
      bodice(p, b, 'main', 200);
      p.fold('main-', '3,18,1.6 6,110,2.4 4,197,2').add('main+', '18,60! 40,58! 40,80! 29,87! 18,82!');
      buttons(p, 'light', 8, 36, 160, 4);
      collar(p, 'main+');
      belt(p, b.her, 'dark', b.her ? 117 : 184);
    },
    sleeve: { cuff: 'main+' },
  },
  /** A shirt with rolled sleeves, a waistcoat or braces. */
  waistcoat: {
    legs: 'trousers',
    chest: (p, b) => {
      const hem = long(b, 196);
      bodice(p, b, 'light', 198, 0, null);
      jacket(p, b, 'main', hem, 82, b.her ? -5 : -8);
      p.at({ wide: b.her ? 0.78 : 1 }, (q) => {
        q.line('main-', '-9,8,2 -14,40,4 2,82,2', '14,8,2 18,40,4 11,82,2').add('main+', '20,134! 42,131! 42,139! 20,142!');
        if (!b.her) q.line(GOLD, '10,122,2.6 24,136,3.2 38,131,2.6');
        q.add('dark', '0,8! 13,7! 15,18! 12,60 6,74 1,60 -1,19!');
      });
      buttons(p, 'dark', 7, 98, hem - 16, 4);
      collar(p);
    },
    sleeve: { of: 'light', to: 0.6, wide: [38, 34, 30], cuff: 'light+' },
  },
  braces: {
    legs: 'trousers', legOf: 'second', prints: ['stripes', 'check'],
    chest: (p, b) => {
      const w = b.her ? 0.76 : 1;
      bodice(p, b, 'main', 200);
      p.fold('main-', '4,18,1.6 5,110,2.4 4,198,2');
      p.at({ wide: w }, (q) => q.line('dark', '-31,9,9 -27,100,9 -31,176,9', '32,8,9 34,100,9 31,176,9').add(LEATHER, '-37,166! -24,166! -22,186! -29,200! -39,186!', '25,166! 38,166! 40,186! 32,200! 23,186!').add(GOLD, '-35,118! -20,118! -20,127! -35,127!', '27,117! 42,117! 42,126! 27,126!'));
      buttons(p, 'light', 8, 40, 160, 4);
      collar(p);
    },
    sleeve: { to: 0.62, wide: [38, 34, 30], cuff: 'main+' },
  },
  jersey: {
    legs: 'trousers',
    chest: (p, b) => {
      const y = long(b, 208);
      bodice(p, b, 'main', y);
      hoops(p, 'second', b.her, 58, 98, 20, 8);
      p.add('main+', '-16,-11! 0,-3 15,-12! 23,2 14,13 1,18 -15,14 -24,3').add('main-', [knot([-edgeAt(b.her, y - 14, false) - 0.6, y - 14], true), knot([0, y - 9]), knot([edgeAt(b.her, y - 14) + 0.6, y - 14], true), knot([edgeAt(b.her, y) + 0.6, y + 1], true), knot([0, y + 6]), knot([-edgeAt(b.her, y, false) - 0.6, y + 1], true)]);
    },
    sleeve: { cuff: 'main-' },
  },
  /** Baseball, football: short sleeves and a stripe. */
  kit: {
    legs: 'breeches', legOf: 'light', sockOf: 'main',
    chest: (p, b) => { bodice(p, b, 'light', long(b, 206), 0, null); p.at({ wide: b.her ? 0.7 : 1 }, (q) => q.line('main', '-40,14,3.6 -36,100,3.6 -40,198,3.6', '-19,9,3.6 -16,100,3.6 -18,202,3.6', '26,10,3.6 28,100,3.6 26,202,3.6', '45,18,3.6 44,100,3.6 44,198,3.6')); p.line('main', '3,16,5 5,110,5 3,184,5'); belt(p, b.her, 'dark', 184); p.add('main', '-17,-8! 0,2 17,-9! 21,2 2,13 -20,3!'); },
    sleeve: { of: 'light', to: 0.5, wide: [39, 37, 35], cuff: 'main' },
  },
  football: {
    legs: 'shorts', legOf: 'light', sockOf: 'main',
    chest: (p, b) => { bodice(p, b, 'main', long(b, 208), 0, null); hoops(p, 'light', b.her, 74, 100, 40, 24); p.add('light', '-17,-8! 0,9 17,-9! 22,2 2,22 -20,3!'); },
    sleeve: { to: 0.48, wide: [39, 37, 36], cuff: 'light' },
  },
  coat: {
    legs: 'trousers', legOf: 'dark',
    chest: (p, b) => { shirt(p, 'dark'); jacket(p, b, 'main', b.her ? 136 : 158, 90, 2); lapels(p, b, 'main+', 92, 1.12); },
    skirt: { long: 0.6, flare: [27, 46], slit: true },
    over: (p, b, edge) => {
      p.at(b.chest, (q) => { buttons(q, 'dark', -10, 108, b.her ? 156 : 172, 3); buttons(q, 'dark', 26, 107, b.her ? 155 : 171, 3); });
      if (!b.bent) p.add('main-', panel(edge, 0.2, 0.27, 0.66, 0.94));
    },
    sleeve: { wide: [41, 36, 31], cuff: 'main+' },
  },
  'frock coat': {
    legs: 'trousers', legOf: '#7d766c',
    chest: (p, b) => {
      p.at({ wide: b.her ? 0.84 : 1 }, (q) => {
        q.add('light', '-19,-8! 0,0 17,-9! 26,30 20,90 6,110! -10,80 -24,30').add('second', '-24,46! -8,78 5,96! 18,78 30,46! 36,100 33,152! 6,168 -26,152! -28,96');
        buttons(q, GOLD, 4, 108, 146, 3);
        q.line(GOLD, '6,126,2.4 18,140,3 30,132,2.4').add('dark', '-13,3! 1,9 15,2! 16,21! 2,16 -14,22!').dots('dark', 5, [1, 12]);
      });
      jacket(p, b, 'main', b.her ? 136 : 160, 154);
      p.at({ wide: b.her ? 0.8 : 1 }, (q) => q.add('main+', '-16,-10! -32,4 -36,34! -28,38! 0,150! 2,140 -20,60 -14,14', '15,-11! 32,3 38,33! 31,37! 14,150! 12,138 25,60 16,13'));
    },
    skirt: { long: 0.56, flare: [24, 36], slit: true },
    sleeve: { cuff: 'light' },
  },
  uniform: {
    legs: 'trousers', legOf: 'main-',
    chest: (p, b) => {
      bodice(p, b, 'main', long(b, 214), 0, null);
      p.fold('main-', '4,18,1.6 6,120,2.6 5,140,2').at({ wide: b.her ? 0.76 : 1 }, (q) => q.add('main+', '14,54! 44,50! 44,59! 29,65! 14,62!', '-44,51! -18,54! -18,62! -31,66! -44,60!').add('main+', '18,166! 44,163! 44,174! 18,177!'));
      buttons(p, GOLD, 10, 34, 122);
      p.add('second', '-17,-12! 0,-4 17,-13! 22,2 3,13 -20,3!').add('dark', '3,-5! 4,13!  -1,12! -1,-4!');
      belt(p, b.her, 'dark', b.her ? 118 : 142);
    },
    sleeve: { wide: [39, 32, 25], cuff: 'second' }, buttoned: true,
  },
  /** Of a common soldier of 1914: a belt over a tunic, and boots to the knee. */
  'field uniform': {
    legs: 'boots', legOf: 'main-',
    chest: (p, b) => {
      bodice(p, b, 'main', long(b, 214), 0, null);
      p.fold('main-', '4,18,1.6 6,120,2.6 5,140,2').at({ wide: b.her ? 0.76 : 1 }, (q) => q.add('main+', '14,54! 44,50! 44,59! 29,65! 14,62!', '-44,51! -18,54! -18,62! -31,66! -44,60!').add('main+', '14,168! 46,164! 46,176! 14,180!'));
      buttons(p, GOLD, 10, 30, 124);
      p.add('main-', '-17,-12! 0,-4 17,-13! 22,2 3,13 -20,3!');
      belt(p, b.her, LEATHER, b.her ? 118 : 146);
      p.at({ wide: b.her ? 0.76 : 1 }, (q) => q.add(LEATHER, '20,136! 44,133! 44,158! 20,161!', '-46,134! -22,137! -22,161! -46,157!'));
    },
    sleeve: { wide: [39, 33, 26], cuff: 'main-' },
  },
  officer: {
    legs: 'boots', legOf: 'second',
    chest: (p, b) => {
      p.add('light', '-14,-9! 14,-10! 14,30! -8,30!').add('dark', '1,7! 10,7! 12,20! 7,46! 1,20!');
      jacket(p, b, 'main', long(b, 220), 50);
      lapels(p, b, 'main+', 54, 0.92);
      p.at({ wide: b.her ? 0.74 : 1 }, (q) => {
        q.add('main+', '16,156! 46,153! 46,165! 16,168!').line('dark', '-34,14,7 6,90,7 48,146,7');
        q.add('#a8322d', '24,56! 33,55! 33,65! 24,66!').add(GOLD, '33,55! 42,54! 42,64! 33,65!').add('#2f5489', '42,54! 50,53! 50,63! 42,64!').add(GOLD, '-52,10! -34,2! -32,10! -52,20!', '34,2! 52,11! 52,20! 32,10!');
      });
      buttons(p, GOLD, 9, 70, 128, 3);
      belt(p, b.her, 'dark', b.her ? 118 : 142);
    },
    sleeve: { wide: [40, 33, 26], cuff: 'main+' },
  },
  /** To the knee, with a belt: the old days. */
  tunic: {
    legs: 'boots', legOf: 'second', prints: ['border'],
    chest: (p, b) => { bodice(p, b, 'main', waistOf(b)); p.at({ wide: b.her ? 0.8 : 1 }, (q) => q.add('second', '-18,-9! -28,4 -24,16 4,56! 30,14 32,2 19,-10! 3,34!').add('light', '-15,-9! 3,32! 16,-10! 4,-3').line('second', '-6,8,2.4 10,14,2.4', '-2,18,2.4 7,23,2.4')); },
    skirt: { long: 0.36, flare: [22, 42], print: 'border' },
    over: (p, b) => p.at(b.chest, (q) => { belt(q, b.her, LEATHER, undefined, GOLD); if (!b.bent) q.add(LEATHER, '12,152! 20,152! 24,206! 17,214! 10,206!'); }),
    sleeve: { wide: [40, 35, 28], cuff: 'second' },
  },
  /** Down to the ground. */
  robe: {
    legs: 'bare', legOf: 'dark',
    chest: (p, b) => { bodice(p, b, 'main', waistOf(b), 0, null); p.at({ wide: b.her ? 0.8 : 1 }, (q) => q.add('second', '-17,-10! -30,2 -28,14 4,66! 32,12 33,0 18,-11! 4,42!').add('light', '-14,-10! 4,40! 15,-11! 3,-4')); },
    skirt: { long: 0.97, flare: [26, 52] },
    over: (p, b, edge) => { p.add('second', band(edge, 0.94, 0.985, 0, 6)); p.at(b.chest, (q) => rope(q, b, 'second')); },
    sleeve: { wide: [40, 46, 58], edge: 'second' },
  },
  dress: {
    waisted: true, legs: 'bare', shoeOf: 'main-', prints: ['dots', 'check', 'border', 'stripes'],
    chest: (p, b) => { bodice(p, b, 'main', 122); p.fold('main-', '4,24,1.4 5,66,2.4 3,112,1.4'); buttons(p, 'light', 8, 34, 92, 4); collar(p, 'light', 1.02); },
    skirt: { long: 0.58, flare: [20, 74] },
    over: (p, b) => p.at(b.chest, (q) => belt(q, true, 'light', 110, 'main-')),
    sleeve: { to: 0.36, wide: [42, 40, 40], cuff: 'light' },
  },
  'long dress': {
    waisted: true, legs: 'bare', legOf: 'dark', prints: ['border', 'stripes', 'dots'],
    chest: (p, b) => {
      bodice(p, b, 'main', 124);
      p.add('light', '-14,-14! 0,-7 14,-15! 18,2 10,8 13,40 3,56! -8,40 -5,9 -17,4');
      p.fold('main-', '-16,8,1.4 -13,50,2.6 1,112,1.4', '19,8,1.4 19,50,2.6 7,112,1.4').add('#a8322d', '1,-2 7,4 1,10 -5,4').dots(GOLD, 3, [1, 4]);
    },
    skirt: { long: 0.98, flare: [26, 84] },
    over: (p, b) => p.at(b.chest, (q) => belt(q, true, 'second', 112, false)),
    sleeve: { wide: [46, 29, 20], cuff: 'light' },
  },
  gown: {
    waisted: true, legs: 'bare', legOf: 'dark',
    chest: (p, b) => {
      p.add('skin', '-12,-9! 12,-10! 25,5 40,14 38,40 0,50 -36,40 -41,14 -26,5');
      p.add('main', '-45,26! -22,36 1,48 24,34 47,24! 49,54 41,84 29,126! 0,133 -28,126! -34,88 -43,54').add('main-', '47,24! 49,54 41,84 29,126! 16,131! 24,84 30,54 36,30');
      p.add('second', '-12,46! 1,50 14,45! 9,96 2,130! -5,96').line('main-', '-6,62,2 8,72,2', '8,62,2 -5,72,2', '-4,80,2 7,90,2', '7,80,2 -3,90,2');
      p.add('light', '-46,22! -20,32 1,44 24,30 48,20! 48,31 36,33 33,42 22,40 16,50 6,48 1,57 -6,48 -15,50 -21,42 -31,44 -35,35 -46,34').dots(GOLD, 3.4, [-9, 6], [-3, 9], [4, 9], [10, 6]).dots('#a8322d', 5, [1, 15]);
      void b;
    },
    skirt: { long: 0.99, flare: [36, 116] },
    over: (p, _, edge) => {
      // The overskirt parts in front, and is caught up with bows.
      p.add('second', panel(edge, 0.02, 0.985, 0.3, 0.72, [0.42, 0.6])).add('second-', panel(edge, 0.3, 0.98, 0.42, 0.47, [0.47, 0.48]), panel(edge, 0.24, 0.98, 0.57, 0.63, [0.54, 0.55]));
      for (const [t, a] of [[0.34, 0.375], [0.62, 0.33], [0.34, 0.645], [0.62, 0.69]] as const) { const [x, y] = edge(t, a); p.add('light', `${x},${y}! ${x - 13},${y - 8} ${x - 13},${y + 7} ${x},${y}! ${x + 13},${y - 8} ${x + 13},${y + 7}`); }
    },
    sleeve: { to: 0.36, wide: [52, 50, 38], cuff: 'light' },
  },
  blouse: {
    legs: 'bare', shoeOf: 'dark', prints: ['check', 'border', 'stripes', 'dots'],
    chest: (p, b) => { bodice(p, b, 'light', 122, 0, null); p.fold('light-', '-13,16,1.4 -12,60,2.4 -4,112,1.4', '17,16,1.4 18,60,2.4 8,112,1.4'); buttons(p, 'main', 4, 32, 98, 4); collar(p, 'light+', 1.05); p.add('main', '2,8! -13,2 -14,19 2,12! 17,18 16,1', '0,12! -7,36! 1,31! 3,12!', '3,12! 5,33! 12,36! 6,11!'); },
    skirt: { long: 0.64, flare: [18, 50] },
    over: (p, b) => p.at(b.chest, (q) => belt(q, true, 'dark')),
    sleeve: { of: 'light', cuff: 'light+', wide: [42, 33, 24] },
    his: {
      legs: 'trousers',
      chest: (p, b) => { bodice(p, b, 'light', 200, 0, null); p.fold('light-', '4,18,1.6 6,110,3 4,198,2', '-22,24,1.4 -18,90,2.6 -26,180,1.4'); p.add('skin', '-13,-9! 3,44! 15,-10!'); collar(p, 'light+', 1.12); belt(p, false, 'dark', 182); },
      sleeve: { of: 'light', cuff: 'light+', wide: [42, 40, 34] },
    },
  },
  apron: {
    legs: 'bare', legOf: 'dark', prints: ['stripes', 'dots'],
    chest: (p, b) => { bodice(p, b, 'main', 122); p.add('light', '-22,38! -10,34 0,40 12,34 26,37! 27,120! -26,120!').line('light', '-29,8,8 -25,24,8 -19,42,8', '30,7,8 28,24,8 23,42,8'); collar(p, 'light+'); },
    skirt: { long: 0.94, flare: [24, 68] },
    over: (p, b, edge) => {
      const ts: [number, boolean][] = [[0.04, true], [0.3, false], [0.6, false], [0.8, false]];
      p.add('light', [...ts.map(([t, c]) => knot(edge(t, 0.2 + t * 0.06), c)), knot(edge(0.87, 0.34)), knot(edge(0.885, 0.56)), knot(edge(0.87, 0.8)), ...ts.reverse().map(([t, c]) => knot(edge(t, 0.88), c))]);
      p.fold('light-', ...[0.42, 0.68].map((f) => [0.12, 0.4, 0.7, 0.86].map((t, n): Joint => [...edge(t, f), 1 + n * 1.8])));
      const [[x, y], [u, v]] = [edge(0.36, 0.56), edge(0.36, 0.8)];
      p.add('light-', `${x},${y}! ${u},${v}! ${u},${v + 34}! ${(x + u) / 2},${(y + v) / 2 + 42} ${x},${y + 34}!`).add('light', `${x - 1},${y - 1}! ${u + 1},${v - 1}! ${u + 1},${v + 6}! ${x - 1},${y + 6}!`);
      p.at(b.chest, (q) => q.add('light', '-26,120! -44,102 -62,106 -58,124 -28,127!', '-28,122! -46,138 -56,172! -44,176! -26,130!', '-30,112! 0,119 31,112! 31,126! 0,133 -30,126!'));
    },
    sleeve: { wide: [42, 28, 21], cuff: 'light' },
    his: {
      legs: 'trousers',
      chest: (p, b) => { bodice(p, b, 'light', 200, 0, null); p.at({}, (q) => q.line('main', '-27,8,8 -22,60,8', '28,7,8 28,60,8').add('main', '-28,56! 32,54! 41,104 50,136! 53,204! 0,210 -52,204! -48,136! -38,104').add('main-', '32,54! 41,104 50,136! 53,204! 33,208! 33,136 26,104 21,55!')); p.add('#a8322d', '-19,-12! 0,-4 17,-13! 24,3 10,17! 14,40! 3,28! -6,41! -4,18! -23,8'); p.line('second', '-47,140,6 0,146,6 50,140,6').line('second', '8,146,5 16,170,5 14,196,4', '4,146,5 0,168,5 -2,186,4'); },
      skirt: { long: 0.52, flare: [20, 26] },
      sleeve: { of: 'light', to: 0.62, wide: [40, 36, 33], cuff: 'light+' },
    },
  },
  /** In court. */
  'judge’s robe': {
    legs: 'bare', legOf: 'dark',
    chest: (p, b) => { bodice(p, b, 'main', waistOf(b), 0, null); p.at({ wide: b.her ? 0.78 : 1 }, (q) => q.add('dark', '-17,-12! -34,2 -30,60 -24,142! -2,142! -5,44', '17,-13! 36,0 38,60 42,142! 20,142! 14,44')); p.add('light', '-15,-14! 0,-7 14,-15! 18,2 1,8 -17,3!', '-5,4! 2,5! 0,46! -14,43!', '3,5! 10,4! 20,42! 7,46!'); },
    skirt: { long: 0.97, flare: [30, 54] },
    over: (p, _, edge) => void p.add('dark', panel(edge, 0.03, 0.975, 0.24, 0.42, [0.26, 0.48]), panel(edge, 0.03, 0.975, 0.62, 0.8, [0.7, 0.9])),
    sleeve: { wide: [42, 48, 60], edge: 'dark' },
  },
  'white coat': {
    legs: 'trousers', legOf: 'dark',
    chest: (p, b) => {
      p.add('main', '-20,-6! -10,-6 16,-4! 24,26 18,80 8,122! -6,70 -20,24').add('light', '-18,-11! -6,-6 3,8! -9,21! -23,5', '17,-12! 8,-6 3,8! 15,20! 24,3').add('dark', '0,9! 12,8! 13,19! 0,20!', '2,19! 11,19! 17,82 8,104! -1,82');
      jacket(p, b, 'light', b.her ? 136 : 158, 104, 2);
      lapels(p, b, 'light+', 106);
      p.at({ wide: b.her ? 0.76 : 1 }, (q) => { q.line('light-', '24,58,2 48,56,2').line('main', '32,44,4 32,62,3').line('#a8322d', '39,46,4 39,62,3').line('light-', '22,150,2 49,147,2'); buttons(q, 'light-', 10, 118, 150, 2); });
    },
    skirt: { long: 0.52, flare: [25, 38], of: 'light', slit: true },
    sleeve: { of: 'light', cuff: 'light+' },
  },
  dungarees: {
    legs: 'trousers', legOf: 'main',
    chest: (p, b) => {
      bodice(p, b, 'light', 200, 0, null);
      hoops(p, '#a8322d', b.her, 28, 100, 18, 4);
      p.at({ wide: b.her ? 0.78 : 1 }, (q) => q.line('main', '-31,8,12 -28,96,12', '33,7,12 35,96,12').add('main', '-38,84! 0,88 42,82! 46,118 52,150 54,206! 0,211 -53,206! -49,150 -42,118').add('main-', '42,82! 46,118 52,150 54,206! 34,210! 34,150 28,86!').add('main+', '-18,106! 20,104! 21,134! 2,142! -17,136!').add('main+', '26,158! 48,156! 46,180! 30,184!').dots(GOLD, 6, [-28, 92], [35, 90]));
      collar(p, 'light+');
    },
    sleeve: { of: 'light', to: 0.6, wide: [40, 36, 33], cuff: 'light+' },
  },
  nightshirt: {
    legs: 'bare', barefoot: true, prints: ['stripes'],
    chest: (p, b) => { bodice(p, b, 'light', waistOf(b)); p.add('light+', '-4,10! 13,10! 12,76! 5,82! -3,76!'); buttons(p, 'main', 5, 26, 66, 3); collar(p, 'light+', 1.04); },
    skirt: { long: 0.66, flare: [24, 52], of: 'light' },
    sleeve: { of: 'light', cuff: 'light+', wide: [40, 36, 31] },
  },
  pyjamas: {
    legs: 'trousers', legOf: 'main', shoeOf: 'second',
    chest: (p, b) => { bodice(p, b, 'main', long(b, 214), 0, 'stripes'); p.add('second', '-17,-10! -30,2 -28,12 2,56! 5,212! 9,212! 8,54! 32,10 33,0 17,-11! 5,30!').add('skin', '-13,-9! 5,28! 14,-10!'); buttons(p, 'light', 7, 72, 180, 4); p.add('main+', '20,62! 42,60! 42,84! 20,86!'); },
    sleeve: { cuff: 'second', print: 'stripes' },
  },
  raincoat: {
    legs: 'trousers', legOf: 'dark',
    chest: (p, b) => {
      p.add('light', '-17,-8! 0,0 16,-9! 20,20 4,50! -16,20').add('dark', '0,8! 11,8! 12,18! 8,44! 1,18!');
      jacket(p, b, 'main', b.her ? 134 : 156, 58, 3);
      p.at({ wide: b.her ? 0.8 : 1 }, (q) => q.add('main+', '-17,-17! -34,-2 -43,24! -31,30! -36,42! 0,74! -4,40 -13,10', '16,-18! 34,-4 44,23! 33,29! 38,41! 9,74! 13,38 15,9'));
      for (const x of [-16, 26]) buttons(p, 'dark', x, 84, b.her ? 102 : 118, 2);
    },
    skirt: { long: 0.64, flare: [25, 58], slit: true },
    over: (p, b, edge) => { p.at(b.chest, (q) => { const y = b.her ? 113 : 135; belt(q, b.her, 'main+', y, LEATHER); if (!b.bent) q.add('main+', `17,${y + 6}! 26,${y + 12} 34,${y + 44}! 25,${y + 48}! 17,${y + 20}!`); }); if (!b.bent) p.add('main-', panel(edge, 0.24, 0.3, 0.68, 0.92)); },
    sleeve: { wide: [43, 38, 33], cuff: 'main+' },
  },
  'fur coat': {
    legs: 'bare', legOf: 'dark',
    chest: (p, b) => { bodice(p, b, 'main', b.her ? 134 : 156, 4, null); p.fold('main-', '6,60,2 8,110,3 9,150,2'); p.at({ wide: b.her ? 0.86 : 1 }, (q) => q.add('second', '-18,-18! -36,-14 -46,4! -56,18 -48,34! -46,52 -28,52! -16,70 2,66! 18,72 24,54! 42,52 42,34! 54,18 42,4! 36,-14 18,-19! 14,6 4,26 -8,8').line('second-', '-38,8,1 -36,20,4 -28,28,1', '-22,22,1 -20,34,4 -10,42,1', '36,8,1 34,20,4 26,28,1', '18,30,1 18,42,4 8,52,1')); },
    skirt: { long: 0.72, flare: [32, 58], slit: true },
    over: (p, _, edge) => void p.add('second', band(edge, 0.93, 1.0, 0.025)).line('main-', ...[[0.3, 0.2], [0.42, 0.34], [0.34, 0.68], [0.55, 0.16], [0.6, 0.42], [0.5, 0.72], [0.74, 0.26], [0.76, 0.66]].map(([t, a]) => { const [x, y] = edge(t, a); return `${x},${y - 8},1 ${x + 1},${y},4.4 ${x + 1},${y + 8},1`; })),
    sleeve: { wide: [46, 43, 40], cuff: 'second' },
  },
  cassock: {
    legs: 'bare', legOf: 'dark',
    chest: (p, b) => { bodice(p, b, 'main', waistOf(b), 0, null); p.add('light', '-15,-15! 0,-8 14,-16! 17,-3! 0,5 -17,-1!'); p.add('main+', '-19,-3! 1,5 19,-4! 34,4 58,22! 52,34 20,30 5,24! -10,31 -44,34 -56,22! -34,6').dots('second', 3.4, ...[34, 50, 66, 82, 98, 114].map((y): Point => [7 + y * 0.02, y])); },
    skirt: { long: 0.98, flare: [28, 52] },
    over: (p, b, edge) => { p.at(b.chest, (q) => { belt(q, b.her, 'second', undefined, false); if (!b.bent) q.add('second', '-22,146! -4,150! 0,256! -8,250! -16,258! -22,250!'); }); p.dots('second', 3.4, ...[0.3, 0.38, 0.46, 0.54, 0.62, 0.7, 0.78].map((t) => edge(t, 0.6))); },
    sleeve: { wide: [39, 34, 29], cuff: 'main+' },
  },
  /** A nun's; a man in it is a monk. */
  habit: {
    legs: 'bare', legOf: 'dark',
    chest: (p, b) => { bodice(p, b, 'main', 122, 2, null); p.add('light', '-18,-16! 0,-8 17,-17! 36,2 38,30 8,52 -26,42 -40,12').fold('light-', '-30,12,1.6 -10,32,3.4 14,34,1.6'); },
    skirt: { long: 0.99, flare: [26, 62] },
    over: (p, b, edge) => { p.add('main+', panel(edge, 0.02, 0.965, 0.34, 0.68, [0.24, 0.8])); p.fold('main-', [0.2, 0.55, 0.8, 0.96].map((t, n): Joint => [...edge(t, 0.52), 1 + n * 1.3])); p.at(b.chest, (q) => rope(q, b, 'light')); },
    sleeve: { wide: [40, 44, 54], edge: 'main+' },
    his: {
      legs: 'bare', legOf: 'dark', shoeOf: LEATHER,
      chest: (p, b) => { bodice(p, b, 'main', 142, 2, null); p.add('main-', '-20,-20! -48,-14 -62,14 -50,40 -14,54 14,56 42,38 50,16 34,-2 17,-14! 10,8 -8,10 -20,-2').add('main+', '-22,-20! -46,-12 -54,10 -42,28 -14,40 12,42 34,28 40,14 28,0 16,-12! 10,12 -10,14 -20,0').fold('main-', '-42,4,1.6 -26,22,4 -4,30,1.6'); },
      skirt: { long: 0.98, flare: [27, 54] },
      over: (p, b) => p.at(b.chest, (q) => rope(q, b, 'light')),
      sleeve: { wide: [43, 48, 60], edge: 'main+' },
    },
  },
  'dressing gown': {
    legs: 'trousers', legOf: 'light', shoeOf: 'second',
    chest: (p, b) => {
      p.add('light', '-18,-8! 0,0 17,-9! 24,26 8,110! -18,30').line('second', '-4,10,2 0,60,2 4,100,2', '10,8,2 12,40,2 10,80,2');
      jacket(p, b, 'main', b.her ? 134 : 156, 112, 3);
      p.at({ wide: b.her ? 0.84 : 1 }, (q) => q.add('second', '-16,-14! -36,0 -39,38 -18,94 4,126! 2,80 -8,40 -11,8', '16,-15! 36,-2 41,36 29,84 8,126! 17,70 18,34 14,6').line('second-', '-26,4,1.4 -28,40,3 -4,104,1.4', '27,3,1.4 30,40,3 13,104,1.4').add('second', '24,140! 48,137! 48,144! 24,147!'));
    },
    skirt: { long: 0.8, flare: [27, 52], slit: true },
    over: (p, b, edge) => { p.add('second', band(edge, 0.945, 1, 0, 6)); p.at(b.chest, (q) => { belt(q, b.her, 'second', b.her ? 112 : 134, false); const y = b.her ? 122 : 144; if (!b.bent) q.line('second', `12,${y},8 22,${y + 40},7 20,${y + 84},7`, `8,${y},8 6,${y + 34},7 0,${y + 66},7`).dots('second-', 7, [20, y + 86], [0, y + 68], [10, y]); }); },
    sleeve: { wide: [42, 38, 35], cuff: 'second' },
  },
  'swimming costume': {
    legs: 'shorts', legOf: 'main', sockOf: 'skin', barefoot: true,
    chest: (p, b) => {
      p.add('skin', trunk(b.her, 198));
      p.add('main', b.her ? '-40,40! -30,6! -19,3! -14,30 0,40 14,30 19,2! 30,5! 43,40! 47,54 41,80 29,118 43,170 47,206! 0,211 -48,206! -46,170 -28,118 -35,86 -42,56' : '-50,42! -36,7! -23,3! -16,34 0,46 16,34 23,2! 36,6! 50,42! 60,64 56,96 50,136 53,182 56,206! 0,211 -56,206! -52,182 -47,136 -55,96 -60,64');
      hoops(p, 'light', b.her, 66, 190, 28, 11);
      p.add(dim('main'), below(shade(b.her, 206), 48));
      if (b.her) p.add('light', '-14,34! 0,44 14,34! 17,38! 0,50 -17,38!');
    },
    sleeve: { to: 0 },
  },
  'prison clothes': {
    legs: 'trousers', legOf: 'light', hoops: 'dark',
    chest: (p, b) => { bodice(p, b, 'light', long(b, 212), 0, null); hoops(p, 'dark', b.her, 24, 206, 26, 13); p.add('light', '26,56! 48,54! 48,68! 26,70!').line('dark', '30,62,3 44,60,3').add('dark', '-17,-10! 0,0 17,-11! 21,3 2,15 -20,6!'); },
    sleeve: { of: 'light', wide: [39, 34, 29] },
  },
  spacesuit: {
    legs: 'boots', legOf: 'main', sockOf: 'light', shoeOf: 'light', boot: 0.8, bulk: 1.28, gloves: 'light',
    chest: (p, b) => {
      p.add('light-', '-34,8! -80,14 -86,40 -84,120 -72,142! -30,140!').add('light', '-34,2! -72,8 -76,34 -74,112 -64,132! -30,132!'); bodice(p, { ...b, her: false }, 'main', long(b, 214), 5, null); p.add('second', '-28,-14! 0,-2 27,-16! 38,6 6,23 -38,9!');
      p.add('dark', '-26,46! 34,44! 36,96! -24,98!').add('light', '-18,54! 0,54! 0,66! -18,66!', '-18,78! 28,76! 28,86! -18,88!').dots('#a8322d', 5.5, [13, 60]).dots(GOLD, 5.5, [26, 59]).line('second', '-26,70,7 -50,84,7 -58,112,7'); belt(p, false, 'second', 146, 'dark');
    },
    sleeve: { wide: [50, 46, 42], cuff: 'second' },
    hoops: 'second',
  },
  rags: {
    legs: 'bare', barefoot: true,
    chest: (p, b) => { bodice(p, b, 'main', 122, 0, null); p.add('skin', '-13,-9! 1,34! 15,-10!'); p.line('main-', '-10,6,3 10,8,3', '-4,17,3 8,19,3'); p.add('second', '-32,62! -12,58! -10,80! -30,83!').line('light', '-33,66,2 -28,64,2', '-32,76,2 -27,75,2', '-13,63,2 -8,62,2', '-12,75,2 -7,74,2'); },
    skirt: { long: 0.72, flare: [20, 52], torn: true },
    over: (p, b, edge) => { p.at(b.chest, (q) => rope(q, { ...b, bent: true }, '#b39468')); p.add('second', panel(edge, 0.48, 0.66, 0.5, 0.74)).line('light', ...[0.52, 0.6].flatMap((t) => [0.5, 0.74].map((a) => { const [x, y] = edge(t, a); return `${x - 5},${y},2.4 ${x + 5},${y},2.4`; }))); },
    sleeve: { to: 0.55, wide: [37, 35, 35] },
    his: {
      legs: 'breeches', legOf: 'second', sockOf: 'skin', barefoot: true, torn: true,
      chest: (p, b) => { bodice(p, b, 'main', 142, 0, null); p.add('skin', '-14,-9! 2,44! 16,-10!'); p.line('main-', '-10,8,3 12,10,3', '-5,22,3 9,24,3'); p.add('second', '20,72! 42,68! 44,92! 22,95!').line('light', '18,78,2 24,77,2', '19,89,2 25,88,2', '39,75,2 46,74,2', '40,86,2 47,85,2'); },
      skirt: { long: 0.29, flare: [20, 32], torn: true },
      over: (p, b) => p.at(b.chest, (q) => rope(q, { ...b, bent: true }, '#b39468')),
      sleeve: { to: 0.6, wide: [39, 36, 36] },
    },
  },
  sari: {
    waisted: true, legs: 'bare', shoeOf: GOLD,
    chest: (p) => { p.add('second', trunk(true, 122)).add('skin', '-12,-9! 0,16 13,-10!'); p.add('main', '-43,16! -20,-2! -4,2! 14,56 34,96! 30,126! 0,132 -29,126! -35,88 -45,52'); p.line(GOLD, '-3,3,6 14,54,6 34,97,6'); p.fold('main-', '-20,8,2 -10,56,4 14,110,2', '-32,16,2 -26,64,4 -6,118,2'); },
    skirt: { long: 0.98, flare: [22, 56], print: 'dots' },
    over: (p, b, edge) => { p.add(GOLD, band(edge, 0.93, 0.985, 0, 6)); p.at(b.chest, (q) => q.add('main-', '-42,16! -24,0! -18,14! -30,60 -34,130 -40,206! -76,198! -66,120 -56,60').add(GOLD, '-39,190! -75,183! -76,197! -40,205!').line('main-', '-34,24,2 -48,90,4 -56,180,5')); },
    sleeve: { of: 'second', to: 0.34, wide: [36, 34, 34], cuff: GOLD },
  },
  /** What people in some trades wear. */
  /** A blazer with a badge and piping, a striped tie, shorts and long socks. */
  'school uniform': {
    legs: 'shorts', legOf: '#6f6a70', sockOf: 'main', shoeOf: 'dark',
    chest: (p, b) => {
      const y = long(b, 212);
      shirt(p, 'third');
      jacket(p, b, 'main', y, 104);
      lapels(p, b, 'main+', 104);
      p.at({ wide: b.her ? 0.8 : 1 }, (q) => { q.add('#c89a3a', '24,58! 46,58! 46,74 35,86 24,74').add('main', '35,62! 38,69! 44,70! 39,74! 40,80! 35,77! 30,80! 31,74! 26,70! 32,69!').add('main+', '18,150! 47,147! 48,158! 20,162!'); buttons(q, '#c89a3a', 9, 122, 150, 2); });
    },
    sleeve: { cuff: 'light', edge: '#c89a3a' },
  },
  'sailor suit': {
    legs: 'wide', legOf: 'main',
    chest: (p, b) => {
      const y = long(b, 208); bodice(p, b, 'main', y, 0, null); p.add('light', '-14,-9! 3,62! 16,-10!'); p.line('main', '-9,8,4 13,7,4', '-5,22,4 10,21,4', '-1,36,4 8,35,4');
      p.at({ wide: b.her ? 0.86 : 1 }, (q) => q.add('light', '-16,-11! -40,0 -50,36! -24,42 4,74! -2,40 -11,12', '15,-12! 40,-1 48,32! 26,40 4,74! 12,38 14,10').line('main', '-44,30,2.4 -22,35,2.4 -4,57,2.4', '42,27,2.4 25,33,2.4 12,54,2.4'));
      p.add('#a8322d', '-4,60! 12,60! 22,112! 10,104! 4,84! -2,106! -14,110!').add('#a8322d', '4,56 13,63 4,71 -5,63');
    },
    sleeve: { wide: [40, 36, 31], cuff: 'light' },
  },
  chaps: {
    legs: 'trousers', legOf: LEATHER,
    chest: (p, b) => {
      bodice(p, b, 'second', 198, 0, 'check'); jacket(p, b, 'main', 180, 66, -4);
      p.at({ wide: b.her ? 0.7 : 1 }, (q) => q.line('main-', '-10,20,1.6 -8,62,2.4 0,176,1.6', '14,20,1.6 14,62,2.4 11,176,1.6').add(GOLD, '34,60! 38,70! 48,71! 41,78! 43,88! 34,82! 25,88! 27,78! 20,71! 30,70!'));
      const y = b.her ? 150 : 180; belt(p, b.her, 'dark', y, false); p.add(GOLD, `-6,${y + 2}! 14,${y + 2}! 14,${y + 24}! -6,${y + 24}!`).dots('dark', 5, [4, y + 13]);
      p.add('#a8322d', '-20,-14! 0,-5 18,-15! 30,2 14,20! 4,46! -8,22! -30,6').line('light', '-18,6,3 -14,8,3', '0,14,3 4,16,3', '15,4,3 19,5,3', '1,30,3 5,31,3');
    },
    over: (p, b) => b.legs.forEach((l) => { for (let t = 0.3; t < 0.92; t += 0.075) p.add(dim(LEATHER), [knot(beside(l, t, -13 * b.build.thick), true), knot(beside(l, t + 0.055, -34 * b.build.thick), true), knot(beside(l, t + 0.08, -13 * b.build.thick), true)]); }),
    sleeve: { of: 'second', cuff: 'second-' },
  },
  'running kit': {
    legs: 'shorts', legOf: 'second', sockOf: 'light', boot: 0.84, shoeOf: 'light-',
    chest: (p, b) => {
      p.add('skin', trunk(b.her, 120)); const [l, r] = [edgeAt(b.her, 56, false), edgeAt(b.her, 56)];
      p.add('main', `${-l + 8},42! -32,6! -19,2! -14,26 0,34 14,26 19,1! 32,5! ${r - 8},42! ${r - 0.5},62 ${edgeAt(b.her, 120)},120 ${edgeAt(b.her, 200)},204! 0,210 ${-edgeAt(b.her, 200, false)},204! ${-edgeAt(b.her, 120, false)},120 ${-l + 0.5},62`).add('main-', below(shade(b.her, 204), 48));
      p.add('light', '-19,72! 21,70! 22,112! -18,114!').line('dark', '-6,82,6 -5,104,6', '5,82,5 13,81,5 7,103,6').line('light', '-13,29,4 0,37,4 13,29,4');
    },
    sleeve: { to: 0 },
  },
  tutu: {
    waisted: true, legs: 'bare', shoeOf: 'main',
    chest: (p) => {
      p.add('skin', trunk(true, 112)); p.add('main', '-43,40! -20,34 0,46 20,34 48,38! 42,78 29,118 43,170 42,194! 0,204 -42,194! -46,170 -28,118 -35,86').add('main-', '48,38! 42,78 29,118! 17,120! 25,78 32,38!'); p.line('main', '-30,6,6 -28,40,6', '30,5,6 30,40,6');
      p.add('light-', '-28,114! -92,130 -140,176! -120,176 -110,196! -88,184 -72,208! -46,190 -28,214! -6,194 16,216! 36,194 56,210! 72,186 96,198! 106,176 134,180! 94,130 28,114!');
      p.add('light', '-26,112! -86,124 -130,162! -112,164 -104,184! -84,172 -70,196! -46,178 -29,202! -7,182 14,204! 34,182 54,198! 69,174 91,186! 101,164 125,166! 90,124 26,112!');
      p.add('main+', '-26,112! -72,122 -104,150! -88,150 -80,166! -62,156 -49,174! -29,160 -14,180! 6,162 23,178! 39,158 59,170! 71,150 98,152! 72,122 26,112!').add('light', '-29,109! 0,116 29,109! 30,117! 0,124 -30,117!').line('light-', '-30,126,1.4 -58,158,2.6', '-8,128,1.4 -16,166,2.6', '16,128,1.4 26,166,2.6', '36,124,1.4 66,154,2.6');
    },
    sleeve: { to: 0 },
  },
  'skirt suit': {
    legs: 'bare', prints: ['check'],
    chest: (p, b) => { p.add('light', '-18,-8! 0,0 16,-9! 24,20 10,92! -16,24'); jacket(p, b, 'main', 174, 96, 1); lapels(p, b, 'main+', 98, 1.04); p.add('light', '-16,-11! -6,-4 3,14! -14,22! -22,4', '15,-12! 8,-4 3,14! 17,21! 22,2').add('main+', '14,146! 36,142! 38,152! 15,156!'); buttons(p, 'dark', 9, 108, 128, 2); p.dots(GOLD, 5, [28, 48]); },
    skirt: { long: 0.55, flare: [18, 18] },
    sleeve: { wide: [38, 31, 24], cuff: 'light', print: null },
  },
  /** With two rows of gold buttons. */
  'captain’s coat': {
    legs: 'trousers', legOf: 'dark',
    chest: (p, b) => { shirt(p, 'dark'); jacket(p, b, 'main', b.her ? 134 : 156, 66, 3); lapels(p, b, 'main+', 70, 1.06); p.dots(GOLD, 5, ...[88, 110, 132].flatMap((y): Point[] => [[-15, y], [27, y - 1]])); p.at({ wide: b.her ? 0.78 : 1 }, (q) => q.add(GOLD, '-54,12! -34,2! -31,11! -54,22!', '34,2! 56,12! 56,22! 32,11!')); },
    skirt: { long: 0.44, flare: [27, 44], slit: true },
    over: (p, b, edge) => { p.at(b.chest, (q) => q.dots(GOLD, 5, ...[154, 178].flatMap((y): Point[] => [[-15, y], [27, y - 1]]))); if (!b.bent) p.add('main-', panel(edge, 0.3, 0.4, 0.68, 0.92)); },
    sleeve: { wide: [41, 35, 30], cuff: GOLD },
  },
  'flying jacket': {
    legs: 'boots', legOf: 'second',
    chest: (p, b) => { const y = long(b, 196); bodice(p, b, 'main', y, 3, null); p.line(GOLD, `5,40,3 7,120,3 6,${y},3`).add('main-', '22,112! 44,130! 40,135! 19,118!'); p.at({ wide: b.her ? 0.84 : 1 }, (q) => q.add('light', '-20,-16! -44,-6 -48,22 -28,38 -8,44! -2,22 2,44! 26,38 46,18 38,-8 18,-18! 8,2 -10,4').line('light-', '-34,4,1 -34,16,4 -26,26,1', '-18,14,1 -17,25,4 -10,33,1', '30,4,1 31,16,4 24,26,1', '14,16,1 14,26,4 8,34,1')); belt(p, b.her, 'main-', y - 16, false); },
    sleeve: { wide: [44, 38, 31], cuff: 'main-' },
  },
  /** Bare to the hips. */
  bare: {
    legs: 'shorts', sockOf: 'skin', barefoot: true,
    chest: (p, b) => { p.add('skin', trunk(b.her, 198)).add('skin-', shade(b.her, 198, 0, 0.26)); if (!b.her) p.line('skin-', '-34,62,1.4 -16,72,3 0,66,1.4', '6,66,1.4 22,72,3 36,62,1.4', '3,96,1.4 4,130,2.4 3,150,1.4'); p.dots('skin-', 3, [3, 160]); if (b.her) p.add('main', '-43,44! -20,40 2,46 24,40 48,42! 43,82! 0,90 -37,82!'); p.add('main', '-49,174! 0,182 51,174! 54,206! 0,212 -54,206!'); },
    sleeve: { to: 0 },
  },
  /** Nothing but a piece of hide round the hips. */
  loincloth: {
    legs: 'bare', barefoot: true,
    chest: (p, b) => { p.add('skin', trunk(b.her, 198)).add('skin-', shade(b.her, 198, 0, 0.26)); if (!b.her) p.line('skin-', '-34,62,1.4 -16,72,3 0,66,1.4', '6,66,1.4 22,72,3 36,62,1.4', '3,96,1.4 4,130,2.4 3,150,1.4'); p.dots('skin-', 3, [3, 160]); },
    skirt: { long: 0.24, flare: [12, 20], torn: true },
    over: (p, b) => p.at(b.chest, (q) => rope(q, { ...b, bent: true }, '#c9a46a')),
    sleeve: { to: 0 },
  },
} satisfies Record<string, Outfit>;
export type OutfitName = keyof typeof OUTFITS;

/** A spot on a leg, `t` of the way down, `far` in front of it or (less than 0) behind it. */
function beside({ hip, knee, ankle, bend }: Leg, t: number, far: number): Point {
  const [a, b, f] = t < 0.5 ? [hip, knee, t * 2] : [knee, ankle, t * 2 - 1];
  // Round the knee it doesn't jump from one side of the bend to the other.
  const deg = t < 0.42 ? bend[0] : t > 0.58 ? bend[1] : bend[0] + ((bend[1] - bend[0]) * (t - 0.42)) / 0.16;
  return beyond([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f], deg, far);
}

/** What hangs down from the waist, over both legs, however they are bent. */
export function skirtOf(b: Body, { long: down, flare: [top, hem], torn, slit }: Skirt): { shape: Knot[]; edge: Edge; hem: (s: number, down: number) => Point; folds: number } {
  const { chest, her, build } = b;
  const k = build.thick;
  const onChest = ([x, y]: Point): Point => { const a = ((chest.rot ?? 0) * Math.PI) / 180; const u = x * (chest.wide ?? 1); return [chest.x! + u * Math.cos(a) - y * Math.sin(a), chest.y! + u * Math.sin(a) + y * Math.cos(a)]; };
  const [waist, half] = her ? [118, 28] : [136, 49];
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
      const heel: Point = chair ? [behind - (22 + hem * 0.3) * k, low + 4] : [Math.min(back.hip[0] - 34 * k, back.ankle[0] - 40 * k) - (back.bend[1] < 0 ? 26 * k : 0), low];
      const hollow: Point = chair ? [heel[0] + 12 * k, back.knee[1] + 34 * k] : between(under, heel, 0.5, 6);
      return [[chair ? under : between(under, heel, 0.16), lap], [chair ? between(under, hollow, 0.62, -5) : between(under, heel, 0.32, 4), bend], [hollow, knee], [between(hollow, heel, 0.5), between(knee, toe, 0.5)], [heel, toe]];
    }
    // What is long doesn't go up with the foot of whoever runs.
    const soft = back.bend[0] - 26;
    const rear: Leg = down > 0.7 && back.bend[0] - back.bend[1] > 24 ? { ...back, bend: [back.bend[0], soft], ankle: beyond(back.knee, soft - 90, build.shin * 0.92) } : back;
    if (down > 0.7 && front.bend[0] > 42) {
      // Over the knee in front, and down from there.
      const knee: Point = [front.knee[0] + 24 * k, front.knee[1] - (front.bend[0] > 70 ? -8 : 10)];
      const toe: Point = [front.knee[0] + (10 + hem * 0.16) * k, Math.min(ground - 6, front.knee[1] + build.shin * 0.86)];
      const over = front.bend[0] > 70 ? 24 : 28;
      const at = steps.map((t) => beside(rear, t, -wide(t)));
      return [[at[0], beside(front, 0.2, over * k)], [at[1], beside(front, 0.42, over * k)], [at[2], knee], [at[3], between(knee, toe, 0.5, 4)], [at[4], toe]];
    }
    if (kneels && sat) {
      // A short one lies over the knee in front and hangs down a little from it.
      const [x, y] = front.knee;
      const fall: Point[] = [beside(front, 0.2, 30 * k), beside(front, 0.36, 30 * k), [x + 8 * k, y - 27 * k], [x + 23 * k, y - 4 * k], [x + 20 * k, y + (24 + down * 40) * k]];
      return steps.map((t, n) => [beside(back, Math.min(t, 0.5), -Math.max(31 * k, wide(t))), fall[n]]);
    }
    return steps.map((t) => {
      // Whoever kneels has it over the knee: it doesn't follow the lower leg back.
      const to = front.bend[0] - front.bend[1] > 60 ? Math.min(t, 0.5) : t;
      return [beside(rear, t, -wide(t) * (sat ? 0.8 : 1)), beside(front, to, wide(t) * (to < t ? 1.1 : 1))];
    });
  };
  const all = [waistAt, hips, ...rows()];
  const last = all.at(-1)!;
  const [dx, dy] = [last[1][0] - last[0][0], last[1][1] - last[0][1]];
  const wideHem = Math.hypot(dx, dy) || 1;
  const sag = Math.min(12, wideHem * 0.06);
  // The hem goes up and down where the folds are.
  const folds = Math.max(2, Math.min(5, Math.round(wideHem / 42)));
  // A coat is of thicker cloth, and hangs nearly straight.
  const wave = sat ? 0 : slit ? 1.8 : Math.min(6.5, (wideHem / folds) * 0.13);
  const hemAt = (s: number, down: number): Point => { const far = sag * 4 * s * (1 - s) + down; return [last[0][0] + dx * s - (dy / wideHem) * far, last[0][1] + dy * s + (dx / wideHem) * far]; };
  const shape = [
    knot(all[0][0], true), ...all.slice(1, -1).map(([r]) => knot(r)), knot(last[0], true),
    ...(torn
      ? Array.from({ length: 9 }, (_, n) => { const [t, deep] = [(n + 1) / 10, n % 2 ? 5 : -(15 + ((n * 7) % 11))]; return knot(hemAt(t, deep), true); })
      : wave ? Array.from({ length: folds * 2 - 1 }, (_, n) => knot(hemAt((n + 1) / (folds * 2), n % 2 ? -wave : wave))) : [knot(hemAt(0.5, 0))]),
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
  return { shape, edge, hem: hemAt, folds: torn || !wave ? 0 : folds };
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
  const size = b.build.high < 0.8 ? 0.98 : b.her ? 0.9 : 1.04;
  const from = scaled([55, 43, 29], k * (o.bulk ?? 1));
  const boots = o.legs === 'boots';
  const shod = () => o.foot ? footAt(p, it, size, (q) => o.foot!(q, n)) : shoe(p, it, { size, of: n ? dim(o.shoeOf ?? 'dark') : (o.shoeOf ?? 'dark'), high: boots ? 12 : 0, bare: o.barefoot, under: o.legOf && !o.barefoot ? (n ? dim(cloth) : cloth) : n ? 'skin-' : 'skin', slim: b.her && o.legs === 'bare' && b.build.high > 0.8 });
  /** The far one is in the shadow as a whole, the near one on one side. */
  const cut = (of: Paper, joints: Joint[], deep = 0.34) => { p.add(n ? dim(of) : of, limb(joints, 'both')); if (!n) p.add(dim(of), shady(joints, of === 'dark' ? deep * 0.8 : deep, of === 'dark')); };
  const bare = (joints: Joint[]) => { p.add(n ? 'skin-' : 'skin', limb(joints, 'both')); if (!n) p.add('skin-', shady(joints, 0.26)); };
  if (o.legs === 'bare') {
    // What is under the skirt anyway isn't cut out, so it can't show at the hip.
    const under = b.pose.seat || !o.skirt ? 0 : o.skirt.long > 0.7 ? 0.5 : 0.24;
    const joints = legLimb(it, scaled([48, 36, 17], k * 1.1), 1, under);
    if (cloth === 'skin') bare(joints);
    else p.add(n ? dim(cloth) : cloth, limb(joints, 'both'));
    shod();
    return;
  }
  if (o.legs === 'trousers' || o.legs === 'wide') {
    shod();
    cut(cloth, legLimb(it, o.legs === 'wide' ? scaled([58, 50, 62], k) : from, 0.985));
    if (o.hoops) round(p, o.hoops, (a, c) => legLimb(it, scaled(from, 1.01), c, a), [0.08, 0.2, 0.32, 0.44, 0.56, 0.68, 0.8, 0.92], 0.055);
    return;
  }
  const sock = o.sockOf ?? (boots ? 'dark' : 'light');
  if (o.legs === 'shorts') bare(legLimb(it, scaled([44, 36, 20], k)));
  const low = legLimb(it, boots ? scaled([46, 42, 28], k * (o.bulk ?? 1)) : scaled([44, 36, 20], k), 1, o.boot ?? (o.legs === 'shorts' ? 0.74 : 0.55));
  if (sock === 'skin') bare(low);
  else cut(sock, low, 0.3);
  shod();
  const to = o.legs === 'shorts' ? 0.42 : o.boot ? o.boot + 0.03 : 0.6;
  cut(cloth, legLimb(it, o.legs === 'shorts' ? scaled([60, 60, 60], k) : boots ? scaled([54, 46, 38], k * (o.bulk ?? 1)) : from, to));
  // The top of the boot is turned down, and breeches have a band under the knee.
  if (boots && !o.boot && !o.bulk) p.add(n ? dim(sock) : lit(sock), limb(legLimb(it, scaled([50, 50, 34], k), 0.64, 0.555), 'both'));
  else if (o.legs === 'breeches' && !o.torn && !o.boot) p.add(n ? dim(cloth, true) : dim(cloth), limb(legLimb(it, scaled([54, 47, 38], k), 0.605, 0.575), 'both'));
  if (o.hoops) round(p, o.hoops, (a, c) => legLimb(it, scaled(from, 1.03), c, a), [0.42, o.boot ?? 0.55], 0.05);
  if (o.torn) for (const [a, c] of [[-20, -8], [-9, 5], [4, 19]]) p.add(n ? dim(cloth) : cloth, [knot(beside(it, 0.58, a * k), true), knot(beside(it, 0.66 + (c % 3) * 0.02, ((a + c) / 2) * k), true), knot(beside(it, 0.58, c * k), true)]);
}

/** The arm on our side, with its beginning on the shoulder. */
function fromShoulder(b: Body, it: Arm, joints: Joint[]): Joint[] {
  const deg = it.bend[0] + (b.chest.rot ?? 0);
  if (deg > 78 || deg < -78) return joints;
  const a = ((b.chest.rot ?? 0) * Math.PI) / 180;
  const [[x, y, w], k] = [joints[0], b.build.wide];
  const [u, v] = [(b.her ? 5 : 8) * k * (1 - Math.max(0, deg) / 110), b.her ? -11 : -12];
  return [[x + u * Math.cos(a) - v * Math.sin(a), y + u * Math.sin(a) + v * Math.cos(a), w * 0.76], [x, y + 3, w], ...joints.slice(1)];
}
export function sleeve(p: Pen, b: Body, it: Arm, asked: Outfit, near: boolean): void {
  const o = hisOwn(b, asked);
  if (o.armAs) return o.armAs(p, b, it, near);
  const s = o.sleeve ?? {};
  const [k, to] = [b.build.thick * (near ? 1 : 0.95), s.to ?? 1];
  const wide = scaled(s.wide ?? SLEEVE, k);
  const start = (joints: Joint[]) => (near ? fromShoulder(b, it, joints) : joints);
  if (to < 1) {
    const arm = start(armLimb(it, scaled([30, 25, 16], k)));
    p.add(near ? 'skin' : 'skin-', limb(arm, 'end'));
  }
  if (!to) return o.plate?.(p, b, it, near);
  const of = (near ? undefined : s.far) ?? s.of ?? 'main';
  const joints = start(armLimb(it, wide, to));
  const cloth = limb(joints, 'end');
  if (near) {
    p.add(of, cloth);
    const print = s.print === null ? undefined : s.print ?? (o.prints?.length && of === 'main' ? b.print : undefined);
    if (print === 'stripes') p.add(inkOf(of), ...[-0.26, 0.02].map((f) => limb(rail(joints, f, 3.4), 'both')));
    else if (print === 'check') { p.add(lit(of), limb(rail(joints, -0.1, 8), 'both')); round(p, lit(of), (a, c) => armLimb(it, wide, c, a), [0.18, 0.4, 0.62, 0.82].filter((t) => t < to - 0.12), 0.05); }
    else if (print === 'dots') p.dots(inkOf(of), 3.6, ...joints.slice(1, -1).map(([x, y], n): Point => [x + (n % 2 ? 5 : -6) * k, y]));
    p.add(dim(of), shady(joints, 0.32));
  } else p.add(s.far ? of : dim(of, true), cloth);
  if (o.hoops) round(p, o.hoops, (a, c) => armLimb(it, wide, c, a), o.bulk ? [0.46] : [0.1, 0.26, 0.42, 0.58, 0.74, 0.9], o.bulk ? 0.07 : 0.07);
  const end = (paper: Paper, from: number, more: number) => p.add(near ? paper : dim(paper), limb(armLimb(it, wide.map((w) => w + more) as [number, number, number], to, Math.max(0, to - from)), 'both'));
  if (s.edge) end(s.edge, 0.07, 1);
  if (s.cuff) end(s.cuff, to < 1 ? 0.085 : 0.075, 2.5);
  // One looks into a wide sleeve.
  if (wide[2] > 40 * k && to === 1) { const [x, y, w] = joints[joints.length - 1]; p.at({ x, y, rot: -it.bend[1] }, (q) => q.add(dim(of, true), [{ x: -w / 2 + 3, y: 0 }, { x: 0, y: -w * 0.13 }, { x: w / 2 - 3, y: 0 }, { x: 0, y: w * 0.1 }])); }
  o.plate?.(p, b, it, near);
}
export const wristHand = (p: Pen, b: Body, it: Arm, near: boolean, kind = b.pose.hands?.[near ? 0 : 1] ?? 'open', of?: Paper) => hand(p, it.wrist, it.bend[1], kind, b.build.high < 0.8 ? 0.92 : b.her ? 0.86 : 1.04, near ? of : dim(of ?? 'skin'));

/** What lies over the chest and the hips follows the body: whoever is stout has a belly in it, and whoever sits on their heels a round behind. */
function follow(p: Pen, { chest, build, her, legs, pose }: Body, from: number, skirt: boolean, belly = 0): void {
  const much = Math.max(0, build.stout - 0.15) * (build.stout > 0.6 ? 1.5 : 1);
  const low = !skirt && !pose.seat && Math.min(legs[0].bend[0], legs[1].bend[0]) > 80;
  if (!much && !low && !belly) return;
  const [c, s] = [Math.cos(((chest.rot ?? 0) * Math.PI) / 180), Math.sin(((chest.rot ?? 0) * Math.PI) / 180)];
  const w = chest.wide ?? 1;
  const soft = (t: number) => { const f = Math.max(0, Math.min(1, t)); return f * f * (3 - 2 * f); };
  const [front, rear] = her ? [38, 28] : [38, 16];
  const push = ([x, y]: readonly [number, number]): readonly [number, number] => {
    const [dx, dy] = [x - chest.x!, y - chest.y!];
    const [u, v] = [(dx * c + dy * s) / w, dy * c - dx * s];
    const bump = v < 140 ? soft((v - 24) / 116) : 1 - 0.85 * soft((v - 140) / 130);
    const out = much * bump * (u > -8 ? front * soft((u + 8) / 58) : -rear * soft((-u - 8) / 40)) + (low && u < 0 ? 20 * soft((v - 110) / 110) * soft(-u / 50) : 0);
// It begins under the breast and is roundest just below the waist.
    if (belly && u > -20) { const round = v < 126 ? soft((v - 48) / 78) ** 0.85 : 1 - soft((v - 132) / 104); const far = belly * 76 * round * soft((u + 20) / 46); return [x + far * c + out * c, y + far * s + out * s]; }
    const up = low && u < 0 ? -12 * soft((v - 120) / 90) * soft(-u / 50) : 0;
    return [x + out * c - up * s, y + out * s + up * c];
  };
  p.pieces = p.pieces.map((q, n) => (n < from ? q : { ...q, ring: q.ring.map(push), holes: q.holes?.map((h) => h.map(push)) }));
}

/** A skirt, and what one sees of the inside of it. */
function drape(p: Pen, { of = 'main' }: Skirt, { shape, edge, hem, folds: many }: ReturnType<typeof skirtOf>): void {
  if (many) p.add(dim(of, true), [knot(edge(0.86, 0.03), true), knot(hem(0.012, 1), true), knot(hem(0.25, 4)), knot(hem(0.5, 4)), knot(hem(0.75, 4)), knot(hem(0.988, 1), true), knot(edge(0.86, 0.97), true)]);
  p.add(of, shape);
}
/** What is on it: the pattern, the side in the shadow and the folds. */
function folded(p: Pen, b: Body, { of = 'main', folds, slit, print = b.print, torn, flare }: Skirt, { edge, hem, folds: many }: ReturnType<typeof skirtOf>): void {
  const sat = Math.max(...b.legs.map((l) => l.bend[0])) > 50;
  const deep = folds || dim(of);
  const [[ax, ay], [bx, by], [cx, cy], [dx, dy]] = [edge(0, 0.5), edge(1, 0.5), edge(1, 0), edge(1, 1)];
  const [tall, wide] = [Math.hypot(bx - ax, by - ay), Math.hypot(dx - cx, dy - cy)];
  if (print === 'stripes') p.add(inkOf(of), ...[0.1, 0.26, 0.42, 0.58, 0.74].map((a) => panel(edge, 0.01, 0.955, a, a + 0.035)));
  if (print === 'check') { const step = Math.max(0.11, 32 / tall); for (let t = 0.1; t < 0.9; t += step) p.add(lit(of), band(edge, t, t + step * 0.27, 0, 4)); p.add(lit(of), ...[0.16, 0.44, 0.7].map((a) => panel(edge, 0.01, 0.955, a, a + 9 / Math.max(60, wide), [a, a + 0.09]))); }
  if (print === 'dots') {
    const step = 21 / tall;
    for (let t = 0.08, n = 0; t < 0.94; t += step, n++) {
      const [[ux, uy], [vx, vy]] = [edge(t, 0), edge(t, 1)];
      const all = Math.max(2, Math.round(Math.hypot(vx - ux, vy - uy) / 24));
      p.dots(inkOf(of), 3.7, ...Array.from({ length: all }, (_, i) => edge(t, (i + (n % 2 ? 0.7 : 0.3)) / all)));
    }
  }
  if (folds === false) return void p.add(dim(of), panel(edge, 0.02, 0.975, 0.8, 0.99, [0.82, 0.99]));
  if (sat) {
    // Over the lap: the shadow is underneath, and the cloth is drawn towards the knees.
    p.add(deep, panel(edge, 0.05, 0.985, 0.01, 0.24, [0.01, 0.3]));
    p.fold(deep, ...[0.42, 0.68].map((a) => [0.3, 0.5, 0.72, 0.99].map((t, n): Joint => [...edge(t, a), 1 + n * Math.min(3, wide * 0.03)])));
    return;
  }
  p.add(deep, panel(edge, 0.02, 0.985, 0.8, 0.995, [slit ? 0.85 : 0.82, 0.99]));
  const border = () => { if (print === 'border') p.add(inkOf(of), band(edge, 0.8, 0.865, 0, 6), band(edge, 0.895, 0.915, 0, 6)); };
  if (torn || !many) return border();
  const at = [0.38, 0.2, 0.46, 0.3];
  if (slit) {
    // It opens at the front from below the last button: one looks at the inside of it.
    const from = tall > 190 ? 0.3 : 0.22;
    const gap = Math.min(34, wide * 0.2);
    const at = (t: number, f: number): Knot => { const [x, y] = edge(t, 0.53); return { x: x + gap * f, y }; };
    const [hx, hy] = hem(0.53, 0);
    p.add(dim(of, true), [{ ...at(from, 0), corner: true }, at((from + 1) / 2, 0.24), { x: hx + gap * 0.62, y: hy + 1, corner: true }, { x: hx - gap * 0.38, y: hy + 1, corner: true }, at((from + 1) / 2, -0.1)]);
    p.fold(deep, ...[0.24].map((a) => [0.36, 0.6, 0.8, 0.98].map((t, n): Joint => [...edge(t, 0.5 + (a - 0.5) * (0.7 + 0.3 * t)), 1 + n * 2.4])));
    return border();
  }
  for (let n = 1; n < many; n++) {
    const s = n / many;
    if (s > 0.86) continue;
    const from = at[n % 4];
    const lean = (t: number) => 0.5 + (s - 0.5) * (0.62 + 0.38 * t);
    const broad = Math.min(flare[1] / 4, (wide / many) * 0.42);
    p.add(deep, limb([...[0, 0.35, 0.7].map((f): Joint => { const t = from + (0.97 - from) * f; return [...edge(t, lean(t)), 1 + broad * f ** 1.5]; }), [...hem(s, -4), broad]], 'end'));
  }
  border();
}

export function torso(p: Pen, b: Body, asked: Outfit): (t: number, across: number) => Point {
  const o = hisOwn(b, asked);
  const hidden = b.pose.seat === 'bed' || b.pose.seat === 'sea' || b.pose.sunk; // the blanket or the water is over it
  const skirt = hidden ? undefined : o.skirt;
  const before = p.pieces.length;
  const him = b;
  if (o.waisted && !b.her) b = { ...b, her: true, chest: { ...b.chest, wide: (b.chest.wide ?? 1) * 1.34 } };
  let edge: Edge = () => [0, 0];
  let drawn = () => {};
  if (skirt) {
    const cut = skirtOf(b, skirt);
    edge = cut.edge;
    drape(p, skirt, cut);
    drawn = () => folded(p, b, skirt, cut);
  }
  p.at(b.chest, (q) => o.chest(q, b));
  drawn();
  if (!hidden) o.over?.(p, b, edge);
  follow(p, him, before, !!skirt, o.belly);
  return edge;
}
export type { Shape };
