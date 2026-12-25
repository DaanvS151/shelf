/** Heads: in profile, looking to the right, 0,0 in the middle and 84 from the crown to the chin. Everything on them turns and grows along. The faces are in faces.ts, the hair is in hair.ts. */
import { blend, lightOf } from '../colour';
import type { Change } from './clothes';
import { blob, ear, eye, mouth, skull, type Face } from './faces';
import { add, all, BEARDS, HAIR, MOUSTACHES, underHat, type Draw } from './hair';
import { HELMETS } from './helmets';
import type { Paper, Pen } from './shape';

export { HAIR };
export type { Face, Profile } from './faces';

const METAL: Paper = '#9aa3ab';
const GOLD: Paper = '#d3a13a';
/** Locks: a little lighter or darker than the hair. */
const strands = (...lines: string[]): Draw => (p) => void p.line('strand', ...lines);
const nothing: Draw = () => {};

/** What one can have on the face. */
export const ON_FACE: Record<string, Draw> = {
  moustache: nothing,
  ...BEARDS,
  glasses: (p) => p.line('dark', '-16,-6.5,3 6,-3.6,3.4').open('dark', blob(18.4, -1.6, 14, 13.4), blob(18.4, -1.6, 10.6, 10)).line('dark', '30,-5,3 35,-3,3').line('light', '11.4,1,1 12.6,-6,2.6 17,-9.4,1'),
  monocle: (p) => p.open(GOLD, blob(19.4, -1.6, 13.4, 13), blob(19.4, -1.6, 10, 9.6)).line(GOLD, '9,8,1.8 4,28,1.8 6,54,1.8').line('light', '12.6,1,1 13.6,-5.6,2.6 18,-9,1'),
  eyepatch: (p) => p.line('dark', '-38,-4,3.6 -8,-14,3.6 30,-27,3.6', '-37,2,3 -6,2,3 12,2,3').add('dark', '7,-11! 18,-14.5 30,-13.5! 29.6,2 22,9 13,7 8,-1').line('second', '12,-8.6,1 19,-11,2.2 26,-10.4,1'),
  'bandaged eye': (p) => p.add('light', '-37,-30! -31,-39! 31,-12! 28,-1!', '-37,3! -35,-8! 14,-9! 14,5!', '5,-13 17,-18 29,-14 30,1 21,10 9,8 3,-1').line('#d9ccb0', '-30,-33,1.4 0,-20,2.4 24,-8,1.4', '-33,-3,1.4 -14,-3,2.4 6,-3,1.4', '9,-9,1.4 17,-3,2.6 25,3,1.4'),
  /** Over the eyes, with a hole to look through, tied behind. */
  mask: (p) => p.add('dark', '-33,-12! -42,-6 -50,6! -42,6 -35,3!', '-34,-10! -44,-12 -54,-6! -44,-2 -35,0!').open('dark', '-34,-13! 2,-13 30,-16! 33,-6 34,3! 26,10 12,9 2,3 -34,1!', '9,-1! 14,-7 22,-8 27,-3! 24,3.6 14,3.6'),
};

/** The papers a head is cut from, for this skin and this hair. */
export function headPapers(skin: string, hair: string): Record<string, string> {
  const [pale, fair] = [lightOf(skin), lightOf(hair)];
  const [r, , b] = [1, 3, 5].map((n) => parseInt(hair.slice(n, n + 2), 16));
  const [grey, blond] = [fair > 0.6 && r - b < 40, fair > 0.6];
  return {
    skin, hair,
    blush: blend(skin, '#c0402c', pale > 0.7 ? 0.25 : 0.28), lip: blend(skin, '#8a2430', pale > 0.7 ? 0.62 : 0.5),
    shade: blend(skin, pale > 0.55 ? '#8a4630' : '#2a1518', pale > 0.7 ? 0.3 : 0.34), sheen: blend(skin, '#fff0d6', pale > 0.7 ? 0.36 : 0.2), white: blend('#fbf3e2', skin, 0.1),
    strand: blend(hair, grey ? '#fffaf0' : blond ? '#fff3d0' : '#e2b98c', grey ? 0.62 : blond ? 0.42 : 0.26), lock: blend(hair, grey ? '#58525a' : blond ? '#6b4526' : '#120c12', grey ? 0.32 : blond ? 0.3 : 0.42),
    brow: grey ? blend(hair, '#5a5458', 0.4) : blond ? blend(hair, '#6b4a30', 0.42) : hair,
  };
}

/** Somebody's head: whose face, and what they have on it. */
export interface Head extends Face {
  hair: string;
  /** All words for what they look like. */
  looks: string[];
  mark?: Draw;
}
/** The face, before the clothes come over the neck. */
export function face(p: Pen, h: Head): void {
  if (h.looks.some((l) => HATS[l]?.faceless)) return;
  HAIR[h.hair]?.under?.(p);
  skull(p, h);
  eye(p, h);
}
/** The hair, the beard, glasses and whatever is on the head. */
export function dress(p: Pen, h: Head): void {
  const hats = h.looks.filter((l) => l in HATS).map((l) => HATS[l]);
  const hides = (['all', 'top', 'none'] as const).find((w) => w === 'none' || hats.some((t) => t.hides === w));
  const bearded = h.looks.some((l) => l in BEARDS && l !== 'sideburns');
  if (!hats.some((t) => t.faceless)) {
    for (const l of h.looks) if (l in BEARDS) ON_FACE[l](p);
    mouth(p, h, bearded);
    for (const l of h.looks) MOUSTACHES[l]?.(p);
    for (const l of h.looks) if (!(l in BEARDS)) ON_FACE[l]?.(p);
  }
  const hair = hides === 'all' ? undefined : hides === 'top' ? underHat(h.hair) : HAIR[h.hair];
  hair?.on?.(p);
  if (hair?.ear && !h.looks.some((l) => /^(beast|spines)/.test(l))) ear(p, h);
  if (hides !== 'all') h.mark?.(p);
  for (const t of hats) {
    t.draw(p, h);
  }
}

/** On the head. */
export interface Hat {
  draw: (p: Pen, h: Head) => void;
  /** How much of the hair one doesn't see any more. */
  hides: 'top' | 'all' | 'none';
  /** Instead of a face: a skull. */
  faceless?: boolean;
  /** What else comes with it: a beast has paws. */
  dress?: Change;
}
export const HATS: Record<string, Hat> = {
  ...HELMETS,
  skullcap: { hides: 'none', draw: add('dark', '16,-47! -4,-55 -28,-49 -42,-28! -30,-30 -4,-42') },
  'top hat': { hides: 'top', draw: all(add('dark', '-54,-18! -30,-15 0,-18 34,-26 46,-35! 36,-37 25,-36! 24,-72 32,-108! 0,-114 -40,-106! -31,-72 -33,-30! -44,-29 -54,-27!'), add('second', '-32,-46! 0,-43 24,-50! 24,-37! 0,-31 -33,-33!')) },
  'bowler hat': { hides: 'top', draw: all(add('dark', '-50,-14! -30,-15 6,-20 40,-24 50,-30! 42,-34 32,-32! 32,-56 8,-68 -16,-66 -36,-50 -38,-26! -48,-24'), add('second', '-38,-32! 0,-35 32,-39! 32,-29! 0,-24 -38,-22!')) },
  'felt hat': { hides: 'top', draw: all(add('dark', '-54,-10! -30,-12 10,-16 46,-10 60,-6! 52,-22 28,-30! 26,-52 16,-62 0,-58 -16,-64 -32,-52 -34,-28! -52,-24'), add('second', '-34,-34! 0,-34 27.5,-36! 28.5,-24! 0,-19 -35,-22!')) },
  cap: { hides: 'top', draw: add('dark', '56,-18! 44,-26 24,-25! -34,-12! -46,-20 -44,-40 -20,-56 10,-56 28,-44 36,-36 50,-29') },
  'baseball cap': { hides: 'top', draw: all(add('main', '-37,-14! -38,-36 -22,-53 2,-55 22,-46 30,-28! 0,-22'), add('second', '22,-34! 44,-32 60,-20! 58,-15! 40,-19 14,-20!')) },
  'school cap': { hides: 'top', draw: all(add('main', '-37,-16! -38,-36 -22,-51 4,-52 24,-42 30,-27! 0,-22'), add('second', '24,-32! 38,-29 46,-20! 28,-20!')) },
  'straw hat': { hides: 'top', draw: all(add('#d9b865', '-72,-6! -50,-16 -30,-20! 0,-14 30,-22! 54,-20 74,-10! 64,-30 34,-34! 30,-54 16,-64 0,-58 -18,-62 -32,-50 -36,-32! -62,-24'), add('second', '-36,-34! 0,-30 34,-36! 32,-24! 0,-17 -34,-22!')) },
  'cowboy hat': { hides: 'top', draw: all(add('#8a5a34', '-76,-34! -60,-14 -30,-14 6,-18 40,-18 66,-22 82,-42! 62,-34 34,-34! 32,-60 18,-72 2,-64 -14,-74 -32,-60 -36,-32! -60,-30'), add('dark', '-36,-36! 0,-36 33,-39! 34,-29! 0,-25 -36,-26!')) },
  bonnet: { hides: 'all', draw: all(add('second', '26,-40! 8,-26 0,-4 -2,16 4,36! -6,44 -20,46! -34,54 -46,44! -44,32! -58,16 -62,-12 -50,-42 -22,-60 8,-58'), add('main', '20,-54! 40,-58 62,-44! 50,-32 32,-30 18,-22 11,-6 9,14 13,34! 8,40 0,38! -8,18 -8,-8 0,-30', '2,38! 14,44 14,56! 4,52 0,46!', '0,40! -12,46 -20,60! -8,60 2,46!', '-1,44! 8,58 6,76! -2,70 -6,72!')) },
  headscarf: { hides: 'all', draw: all(add('main', '28,-30! 14,-46 -10,-54 -34,-42 -46,-14 -44,16 -40,48 -46,72! -20,64 6,60 16,46! 2,40 -6,20 -4,-4 10,-22'), add('second', '28,-30! 10,-22 -4,-4 -6,20 2,40 16,46! 10,50 -8,42 -14,18 -12,-10 6,-32!')) },
  hood: { hides: 'all', draw: add('main', '22,-46! -4,-60 -34,-50 -52,-24 -52,10 -50,44 -56,78! -20,76 20,70 24,54! 6,46 -4,26 -6,2 2,-20 26,-32!') },
  veil: { hides: 'all', draw: all(add('main', '8,-56 -24,-50 -44,-22 -48,24 -62,90 -60,150! -36,158 -14,146! -8,96 -2,56! -14,30 -14,-12 0,-34 26,-34!'), add('light', '26,-36! 4,-42 -14,-22 -18,8 -12,38 0,60 26,58 28,42! 10,40 0,22 -2,-2 6,-22 28,-26!')) },
  crown: { hides: 'none', draw: (p) => p.add('#d3a13a', '-37,-28! -46,-70! -26,-54! -12,-84! 4,-59! 25,-80! 30,-34! 0,-40').dots('#d3a13a', 6, [-46, -72], [-12, -87], [26, -83]).dots('#a8322d', 4.5, [-25, -41], [-5, -48], [16, -47]) },
  tiara: { hides: 'none', draw: (p) => p.add('#d3a13a', '-22,-48! -13,-62! -4,-57 8,-80! 17,-59 28,-62! 31,-34! 24,-41 6,-50').dots('#d3a13a', 4, [-13, -64], [9, -82], [29, -64]).dots('light', 4, [9, -61]) },
  'nurse’s cap': { hides: 'none', draw: all(add('light', '16,-44! 27,-70! 6,-84 -24,-80 -47,-60! -46,-32! -28,-40 -6,-48'), add('main', '-14,-76! -6,-77! -6,-69! 2,-70! 2,-62! -6,-61! -6,-53! -14,-52! -14,-60! -22,-59! -22,-67! -14,-68!')) },
  /** Shaved on top: a monk. */
  tonsure: { hides: 'all', draw: all(add('hair', '29.5,-22! 14,-31 -8,-31 -30,-33 -43,-18 -41,6 -30,28! -18,24 -13,8! -12,-4 -2,-12! 12,-17 29,-13!'), strands('20,-22,1 -4,-24,3 -26,-24,3 -34,-8,1', '-22,-14,1 -30,2,3 -28,16,1')) },
  'maid’s cap': { hides: 'none', draw: add('light', '30,-30! 34,-42 24,-46 22,-58 8,-56 0,-66 -12,-58 -26,-60 -30,-48 -42,-44 -38,-32! -28,-36 -20,-26! 0,-38 14,-37') },
  'chef’s hat': { hides: 'top', draw: add('light', '-36,-18! -36,-46! -54,-58 -52,-84 -30,-92 -8,-104 18,-98 36,-88 46,-70 32,-48! 31,-26! 0,-20') },
  /** Soft, of the same cloth as the uniform, with the flaps buttoned up. */
  'field cap': { hides: 'top', draw: all(add('main', '-40,-18! -45,-38 -38,-54! -8,-52 14,-60 27,-58 33,-46 35,-30! 0,-22', '24,-34! 46,-28 62,-14! 58,-8 40,-14 28,-16!'), add('third', '-41,-15! -44,-38! -14,-36 6,-46! 22,-40 34,-34! 34,-22! 0,-18'), (p) => void p.dots('#d3a13a', 3.4, [20, -32], [27, -31])) },
  mortarboard: { hides: 'top', draw: all(add('dark', '-39,-8! -41,-34 -26,-52 4,-55 26,-46 34,-23! 0,-19'), add('#4a4754', '-40,-46! 6,-29! 76,-52! 74,-46! 6,-22! -40,-39!'), add('dark', '-66,-56! 8,-80! 80,-56! 6,-32!'), (p) => void p.line('#d3a13a', '6,-56,4 44,-50,4 58,-46,4 60,-14,3').dots('#d3a13a', 5, [6, -57]).add('#d3a13a', '56,-18! 64,-18! 68,8! 61,11 53,8!')) },
  'bridal veil': { hides: 'none', draw: all(add('#dfe0de', '4,-54! -20,-58 -44,-36 -56,2 -66,60 -80,130 -96,206! -62,218 -26,204! -24,140 -26,70 -24,20 -20,-14 -8,-36!'), (p) => void p.fold('light', '-26,-38,2 -44,20,4 -62,110,6 -78,204,9', '-14,-36,2 -32,20,4 -42,120,6 -46,210,8').dots('#c9718a', 6.5, [-14, -55], [8, -57], [24, -47]).dots('light', 6, [-25, -49], [-3, -59], [17, -54], [30, -40]).dots('#5d8046', 3.6, [-19, -46], [2, -50], [21, -39])) },
  'peaked cap': { hides: 'top', draw: all(add('main', '-40,-22! -54,-42 -44,-54 -10,-60 24,-66 42,-56 34,-24!'), add('dark', '-41,-28! 0,-34 35,-32! 58,-14 56,-8! 40,-18 32,-20! 0,-20 -40,-14!')) },
  'sailor’s cap': { hides: 'top', draw: all(add('light', '-54,-44! -40,-54 0,-60 40,-54 50,-42! 40,-34 32,-32! -36,-30!'), add('dark', '-38,-35! 0,-38 34,-37! 33,-20! 0,-20 -39,-17!')) },
  helmet: { hides: 'top', draw: all(add('main', '-53,-12! -38,-13 0,-15 40,-17 54,-18! 50,-27 38,-31! 32,-48 2,-57 -30,-50 -39,-28! -50,-22'), (p) => void p.line('dark', '-12,-14,5 0,20,4 12,42,4')) },
  'police helmet': { hides: 'top', draw: all(add('main', '-44,-10! -30,-16 6,-18 36,-20 48,-14! 42,-26 30,-32! 28,-62 14,-86 4,-92! 2,-102 -6,-102 -8,-92! -26,-84 -36,-58 -36,-26!'), add('light', '6,-66! 11,-55! 22,-54! 14,-46! 17,-35! 6,-41! -4,-35! -1,-46! -9,-54! 2,-55!'), add('second', '-36,-32! 0,-34 30,-38! 31,-30! 0,-25 -37,-23!')) },
  'fur hat': { hides: 'top', draw: add('hair', '-42,-14! -50,-28 -42,-44 -40,-60 -20,-68 6,-72 28,-62 38,-44 40,-26 30,-18! 0,-16') },
  'woolly hat': { hides: 'top', draw: all(add('main', '-36,-20! -38,-42 -22,-58 0,-60 22,-52 30,-26! 0,-22', '-12,-58 -10,-74 6,-74 8,-60'), add('second', '-39,-28! 0,-34 31,-34! 32,-19! 0,-16 -39,-12!')) },
  beret: { hides: 'top', draw: add('main', '29,-26! 40,-36 34,-50 8,-60 -24,-58 -50,-42 -54,-24 -38,-18! 0,-24') },
  /** Over the hair as well. */
  blindfold: { hides: 'none', draw: all(add('light', '-41,-14! -8,-15 28,-19! 31,-8 29,3! -8,3 -40,6!', '-38,-9! -56,-8 -72,4! -66,14! -52,6 -38,4!', '-40,-4! -52,8 -58,28! -46,30! -40,16 -34,4!'), (p) => void p.line('second', '-34,-8,1 -8,-8,3 22,-12,1', '-34,0,1 -10,-2,3 20,-4,1')) },
  'bandaged head': { hides: 'none', draw: all(add('light', '-43,-20! -46,-36 -28,-54 -4,-59 20,-52 31,-34! 30,-15! 0,-13 -42,-3!'), (p) => void p.line('second', '-41,-16,2 -6,-34,3 24,-46,2', '-40,-30,2 -6,-24,3 28,-27,2')) },
  fez: { hides: 'none', draw: all(add('#a8322d', '-31,-36! -24,-76! -2,-80 16,-79! 26,-41! 0,-33'), (p) => void p.line('dark', '-4,-79,3 -24,-78,4 -38,-66,4 -38,-52,3').add('dark', '-41,-54! -35,-54! -32,-34! -44,-34!')) },
  'hair ribbon': { hides: 'none', draw: add('second', '-8,-57! 3,-57! -10,-34 -12,-8 -15,10! -24,10! -23,-14 -19,-38', '-6,-55! -20,-78 -40,-74 -36,-54!', '-6,-55! 4,-80 26,-80 22,-60!', '-11,-62! 1,-63! 2,-50! -10,-49!') },
  /** Somebody looks out of it. */
  'space helmet': { hides: 'all', draw: all(add('light', '-34,60! -58,34 -66,-6 -50,-46 -14,-68 26,-66 58,-42 70,-4 60,34 34,60! 0,66'), add('second', '-38,54! 0,62 38,54! 40,66! 0,75 -40,66!', '-62,-14 -52,-18 -46,0 -52,18 -62,14'), add('dark', '-10,-44 26,-48 54,-28 61,2 48,34 18,46 -12,36 -22,-4'), add('skin', '-12,-28! 20,-32 27.5,-18 26.5,-7 37,6! 30,11 32,18 29,22 30,29 23,39 6,41 -12,34!'), add('hair', '30,-18! 28,-34 10,-42 -10,-40 -20,-16 -18,14 -12,33! -6,26 -8,2 0,-12 12,-19 22,-20'), (p) => void p.line('light', '38,-32,2 51,-14,6 53,8,2')) },
  /** Of leather, with the goggles pushed up. */
  'flying helmet': { hides: 'all', draw: all(add('#6b452c', '29,-24! 24,-44 -2,-54 -30,-46 -43,-20 -42,10 -32,28 -16,34! -8,44 4,50! 8,42 -2,30! -4,10 0,-8 12,-20'), (p) => void p.line('dark', '-42,-22,7 -10,-34,7 26,-42,7'), add('light', '12,-46 28,-48 36,-36 30,-24 16,-24 8,-34'), add('dark', '16,-41 26,-42 31,-35 26,-29 17,-29 13,-34')) },
  'gas mask': { hides: 'none', draw: all((p) => void p.line('dark', '-42,-16,6 -10,-18,6 12,-22,6', '-38,14,6 -14,14,6 8,16,6'), add('#5c6152', '4,-32! 28,-32 34,-16 33,4 44,12 46,32 34,46 16,48 2,42 -8,22 -6,-10'), add(METAL, '34,16! 66,22! 64,46! 32,42!'), (p) => void p.line('dark', '56,18,5 53,46,5').add('dark', '20,-23 33,-9 20,5 7,-9').add('second', '20,-16 27,-9 20,-2 13,-9')) },
  turban: { hides: 'all', draw: all(add('light', '31,-16! 38,-32 34,-52 12,-66 -16,-66 -40,-52 -48,-28 -40,-6! -20,2 -12,-6! 0,-20'), (p) => void p.line('second', '-42,-20,4 -10,-40,4 32,-44,4', '-34,-6,4 0,-30,4 34,-30,4')) },
  'flowered hat': { hides: 'none', draw: all(add('dark', '-56,-20! -30,-24 6,-32 44,-34 60,-30! 50,-42 28,-46! 20,-62 -8,-66 -28,-58 -34,-40! -52,-32'), add('light', '-20,-50! -4,-74 -30,-92 -58,-82 -70,-60! -56,-62 -46,-46 -30,-40!')) },
  bandana: { hides: 'top', draw: add('main', '30,-24! 22,-46 -6,-54 -32,-42 -40,-18! -58,-10 -66,8! -48,2 -40,12! -34,-6! 0,-16') },
  'pointed hat': { hides: 'none', draw: all(add('main', '-38,-24! -36,-62 -23,-94 -32,-116 -58,-124 -86,-106! -80,-138 -46,-158 -12,-140 3,-108! 0,-99! 20,-70 32,-32! 0,-32', '-78,-6! -42,-28 0,-36 42,-34 80,-14! 42,-16 0,-19 -42,-10'), add('second', '-37,-45! 0,-49 25.5,-53! 31,-38! 0,-34 -37,-29!'), add('#d3a13a', '4,-52! 19,-54! 20,-34! 5,-32!')) },
  wig: { hides: 'all', draw: all(add('light', '30,-20! 30,-42 12,-58 -14,-58 -38,-44! -56,-34 -52,-18! -66,-6 -54,8! -68,20 -56,34! -68,48 -54,60! -56,76 -34,78 -20,66! -6,58 -12,44! 0,34 -8,22! -2,6 -8,-6! 4,-14 14,-18'), (p) => void p.line('#c4b99f', '18,-38,1 -2,-44,3 -26,-38,3 -38,-28,1', '10,-26,1 -10,-28,3 -30,-22,1', '-50,-14,1 -34,-8,4 -14,-12,1', '-52,12,1 -36,18,4 -14,12,1', '-54,38,1 -36,44,4 -16,36,1')) },
  'side curls': { hides: 'none', draw: add('hair', '-6,-8! 0,-10! 4,2 -2,10 5,18 -1,26 4,34 -2,44! -8,42 -5,34 -10,26 -5,18 -10,10 -6,2') },
};
