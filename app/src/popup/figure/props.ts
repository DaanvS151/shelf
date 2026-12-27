/** What belongs to what somebody does and isn't furniture: an anvil under the hammer, a rope to walk on. As in furniture.ts; `last` comes over the near hand. */
import type { Body } from './body';
import { dim, type Paper, type Pen } from './shape';
import { TALE_PROPS } from './tales';

const WOOD: Paper = '#7a5233';
const PALE: Paper = '#b98a55';
const HEMP: Paper = '#c9a468';
const TWIST: Paper = '#8d6a3a';
const IRON: Paper = '#59606b';
const STEEL: Paper = '#8d979f';
const CLOTH: Paper = '#b39468';
const GLOW: Paper = '#ffd36b';
const FLAME: Paper = '#e07a2c';

type Draw = (p: Pen, b: Body, ground: number) => void;
/** The twist of a rope from here to there. */
const twist = (p: Pen, [ax, ay]: [number, number], [bx, by]: [number, number], wide = 9) => {
  const many = Math.round(Math.hypot(bx - ax, by - ay) / 24);
  p.line(HEMP, `${ax},${ay},${wide} ${bx},${by},${wide}`);
  p.line(TWIST, ...Array.from({ length: many }, (_, n) => { const t = (n + 0.5) / many; const [x, y] = [ax + (bx - ax) * t, ay + (by - ay) * t]; return `${x - 4},${y + 3},2 ${x + 4},${y - 3},2`; }));
};
const grips = (b: Body): [[number, number], [number, number]] => [[b.near.wrist[0] + 9, b.near.wrist[1]], [b.far.wrist[0] + 9, b.far.wrist[1]]];

/** On its block, with a glowing bar on it. */
/** What one chops wood on: a stump with a log upright on it, and what is done already. */
const stump: Draw = (p, b, ground) => p.at({ x: 214 * (b.build.torso / 196), y: ground - 150 * (b.build.shin / 144) }, (q) => {
  q.add('#54331f', '-62,8 -66,80 -74,150! 74,150! 66,80 62,8').add('#7a5233', '-54,14 -58,80 -62,146! 60,146! 56,80 52,14').line('#54331f', '-30,26,4 -34,120,4', '4,30,4 0,134,4', '32,26,4 36,110,4').add('#e2c48f', '-62,8 0,-10 62,8 0,26').line('#b98a55', '-34,8,3 0,-1,3 34,8,3 0,17,3 -34,8,3');
  q.add('#8a5f3c', '-26,4! -26,-92! 24,-92! 24,4! 0,12').add('#e2c48f', '-26,-92 0,-101 24,-92 0,-83').line('#54331f', '-8,-76,3 -10,-10,3', '10,-74,3 12,-14,3');
  for (const [x, y, r] of [[116, 132, 20], [158, 134, 18], [137, 98, 19]] as const) q.dots('#7a5233', r, [x, y]).dots('#e2c48f', r * 0.76, [x, y]).dots('#b98a55', r * 0.36, [x, y]).dots('#e2c48f', r * 0.24, [x, y]);
});
const anvil: Draw = (p, b, ground) => p.at({ x: 206 * (b.build.torso / 196), y: ground - 288 * (b.build.shin / 144) }, (q) => {
  const low = 288 * (b.build.shin / 144);
  q.add(WOOD, `-60,92! 62,92! 58,${(92 + low) / 2} 66,${low}! -64,${low}! -56,${(92 + low) / 2}`).add(dim(WOOD), `24,94! 62,94! 58,${(92 + low) / 2} 66,${low}! 26,${low}! 22,${(92 + low) / 2}`).line(PALE, `-30,108,3 -27,${low * 0.6},4 -34,${low - 12},3`, `4,112,3 8,${low * 0.7},4 4,${low - 16},3`, `38,106,3 34,${low * 0.6},4 40,${low - 14},3`);
  q.add(IRON, '-66,2! 44,2! 48,8 82,8 112,0! 100,22 66,34 38,40! 26,48 24,60 34,76! 46,82 46,94! -52,94! -52,82 -40,76! -28,60 -30,46! -66,32!').add(dim(IRON), '10,40! 26,48 24,60 34,76! 46,82 46,94! 12,94! 14,70 8,52', '-66,22! 66,22! 90,24! 66,34 38,40! -40,40! -66,32!').line('#8a929c', '-62,6,4 42,6,4');
  q.line('dark', '-108,-14,5 -84,-9,6 -34,-8,5', '-108,-2,5 -84,-7,6 -36,-1,5').add(FLAME, '-40,-13! 52,-11! 52,1! -40,1!').add(GLOW, '-4,-12! 40,-11! 40,1! -4,1!');
  q.line(FLAME, '30,-22,5 46,-46,2', '52,-18,5 80,-32,2', '8,-22,5 4,-48,2');
});

const tautRope: Draw = (p, b) => {
  const [near, far] = grips(b);
  const end: [number, number] = [far[0] + 250, far[1] - 26];
  twist(p, near, end, 11);
  // What they have hauled in already lies behind them.
  p.line(HEMP, `${near[0]},${near[1]},10 ${near[0] - 16},${near[1] + 70},10 ${near[0] - 4},${near[1] + 150},10 ${near[0] - 26},${near[1] + 214},9`);
};

/** A blade under each shoe, wherever that is. */
const skates: Draw = (p, b) => {
  for (const { ankle: [x, y], bend } of b.legs) {
    const flat = Math.abs(bend[1]) < 16 ? 0 : Math.max(-70, Math.min(70, -bend[1] * (bend[1] < 0 ? 0.85 : 0.6)));
    p.at({ x, y, rot: flat, size: b.build.head > 1.2 ? 0.95 : 1 }, (q) => q.line(STEEL, '-8,14,5 -8,25,5', '24,14,5 24,25,5').line(STEEL, '-18,27,6 34,27,6 48,22,5 50,14,3'));
  }
};

const tightrope: { behind: Draw; last: Draw } = {
  behind: (p, _b, ground) => {
    for (const s of [-1, 1]) p.line(WOOD, `${s * 262},${ground - 16},12 ${s * 226},${ground + 116},11`, `${s * 262},${ground - 16},12 ${s * 300},${ground + 116},11`, `${s * 243},${ground + 64},8 ${s * 283},${ground + 64},8`);
    twist(p, [-268, ground + 3], [268, ground + 3], 9);
  },
  /** The pole bends a little under its own weight. */
  last: (p, b) => { const y = (b.near.wrist[1] + b.far.wrist[1]) / 2 + 2; const x = (b.near.wrist[0] + b.far.wrist[0]) / 2; p.line(PALE, `${x - 330},${y + 34},7 ${x - 180},${y + 9},9 ${x},${y},10 ${x + 180},${y + 9},9 ${x + 330},${y + 34},7`); },
};

/** By the ankles from a rope; upside down, so the rope goes down here. */
const hung: Draw = (p, b, ground) => {
  const x = (b.legs[0].ankle[0] + b.legs[1].ankle[0]) / 2;
  p.line(HEMP, `${x},${ground - 20},10 ${x},${ground + 150},10`).line(HEMP, `${x - 26},${ground - 34},10 ${x},${ground - 28},11 ${x + 26},${ground - 34},10`, `${x - 26},${ground - 44},10 ${x},${ground - 38},11 ${x + 26},${ground - 44},10`);
};

/** On a rope over the ground behind them. */
const sack: Draw = (p, b, ground) => {
  const [[x, y]] = grips(b);
  const [tx, ty] = [x - 104, ground - 74];
  p.line(HEMP, `${x - 4},${y - 6},9 ${(x + tx) / 2 - 4},${(y + ty) / 2 + 12},9 ${tx},${ty},9`);
  p.at({ x: tx, y: ty }, (q) => {
    q.add(CLOTH, '0,-10! 26,-30 34,-14! 28,2 36,18! 18,18 0,12! -40,34 -64,74! -232,74! -262,60 -266,16 -240,-40 -176,-72 -96,-62 -40,-26').add(dim(CLOTH), '-14,14! -40,34 -64,74! -232,74! -262,60! -200,56 -120,50 -70,28');
    q.line(TWIST, '-4,-14,7 -2,14,7').fold(TWIST, '-10,-2,2 -60,-4,5 -96,20,7', '-14,6,2 -50,24,4 -72,56,6', '-150,-56,2 -196,-30,5 -214,16,7', '-120,40,2 -150,54,4 -190,56,3');
  });
};

/** Round both wrists, with an end that hangs down. */
const boundHands: Draw = (p, b) => {
  const [[ax, ay], [bx, by]] = grips(b);
  const [x, y] = [(ax + bx) / 2 - 8, (ay + by) / 2 - 8];
  p.line(HEMP, `${x - 22},${y - 14},9 ${x + 2},${y - 6},9 ${x + 22},${y - 20},9`, `${x - 20},${y - 4},9 ${x + 4},${y + 4},9 ${x + 24},${y - 10},9`, `${x - 2},${y},8 ${x - 10},${y + 40},7 ${x + 2},${y + 78},7 ${x - 6},${y + 112},6`);
  p.line(TWIST, ...[-16, -4, 8, 18].map((u) => `${x + u - 3},${y - 5 - u * 0.2},2 ${x + u + 4},${y - 12 - u * 0.2},2`), ...[24, 46, 68, 90].map((v) => `${x - 11},${y + v + 3},2 ${x + 1},${y + v - 3},2`)).dots(HEMP, 7, [x, y + 2]);
};
/** Red on the cloth, under the hand. */
const wound: Draw = (p, b) => { const [x, y] = b.near.wrist; p.add('#a3232a', `${x - 20},${y - 6} ${x + 2},${y - 22} ${x + 32},${y - 18} ${x + 42},${y + 2} ${x + 26},${y + 14} ${x + 20},${y + 34} ${x + 12},${y + 16} ${x - 8},${y + 18}`).add('#7f1820', `${x + 4},${y - 10} ${x + 24},${y - 10} ${x + 30},${y + 2} ${x + 14},${y + 8}`); };
/** What their foot caught on. */
const stone: Draw = (p, b, ground) => p.at({ x: b.legs[1].ankle[0] - 34, y: ground + 6 }, (q) => q.add('#827b74', '-52,0! -46,-22 -24,-34! 2,-32 20,-18! 26,0!').add('#a59d92', '-42,-18 -24,-32! 0,-30 12,-20! -8,-16 -20,-8!').add('#55794a', '-66,0! -60,-18 -52,-4! -44,-22 -38,0!', '22,0! 28,-14 34,-3! 42,-16 48,0!'));

export const PROPS: Record<string, { behind?: Draw; over?: Draw; last?: Draw }> = {
  ...TALE_PROPS,
  anvil: { over: anvil }, stump: { over: stump }, 'taut rope': { over: tautRope }, skates: { over: skates }, tightrope, hung: { over: hung }, 'dragged sack': { behind: sack }, 'stone in the way': { behind: stone }, 'bound hands': { last: boundHands }, wound: { over: wound },
};
