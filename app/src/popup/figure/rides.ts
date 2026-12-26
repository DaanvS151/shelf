/** What somebody rides, sails or drives, drawn along with them. `behind` goes first, `over` comes over the lap. 0,0 is between the hips. */
import type { Body } from './body';
import type { Pose } from './pose';
import { dim, type Paper, type Pen } from './shape';

export const WOOD: Paper = '#7a5233';
export const DEEP: Paper = '#54331f';
export const PALE: Paper = '#b98a55';
export const BRASS: Paper = '#d3a13a';
export const HIDE: Paper = '#a35f38';
export const SEAM: Paper = '#cb8f5e';
export const IRON: Paper = 'dark';
export const STEEL: Paper = '#9aa3ab';
export const COPPER: Paper = '#b9653a';
export const VELVET: Paper = '#8e2436';
export const PAGE: Paper = 'light';
export const HORSE: Paper = '#8a5230';
export const GREEN: Paper = '#2f5b45';
export const WATER: Paper = '#3d7c8c';
export const FOAM: Paper = '#b9dcda';

const BARK: Paper = '#6b4a35';
const ROPE: Paper = '#a07c48';
const LEAVES: Paper = '#4f7447';
const LEAF: Paper = '#73995b';
const APPLE: Paper = '#b8402f';
const SAIL_SEAM: Paper = '#e0a272';
const SAIL: Paper = '#c2703f';
const GLASS: Paper = '#b4cfd3';

/** Next to a grown-up man: the legs of a child are shorter, and so is the chair. */
export const legsOf = (b: Body) => (b.build.thigh + b.build.shin) / 290;
/** Where the elbows are when they hang down: as high as a table. */
export const elbowOf = (b: Body) => -(b.build.torso - 38) + b.build.arm;
/** A child rides a pony, but not a dog. */
export const horseOf = (b: Body) => Math.max(1, 0.78 / b.build.high);

export type Draw = (p: Pen, b: Body, ground: number, pose: Pose) => void;

/** A coat, what is darker (the mane, the tail, the hooves) and what lies in the shadow. */
interface Coat {
  of: Paper;
  mane: Paper;
  hoof: Paper;
  far: Paper;
}
const COATS: Record<string, Coat> = {
  brown: { of: HORSE, mane: IRON, hoof: IRON, far: DEEP },
  'grey horse': { of: '#a3a3a8', mane: '#5b5c66', hoof: '#3a3a43', far: '#77787f' },
  'white horse': { of: '#efe5d3', mane: '#c9baa0', hoof: '#6d5f51', far: '#cfc1a8' },
  'black horse': { of: '#3b363d', mane: '#1c191f', hoof: '#1c191f', far: '#28242a' },
};
/** What somebody can say about the horse they ride. */
export const HORSES = Object.keys(COATS).slice(1);
const coatOf = (pose: Pose) => COATS[pose.coat ?? 'brown'];

/** At a trot: 0,0 is where one sits, 406 to the ground. */
const trotting = (q: Pen, { of, mane, hoof, far }: Coat): void => {
  q.line(far, '150,120,78 176,206,42 176,262,36 188,350,22 206,396,18', '-128,120,110 -98,196,60 -112,282,36 -78,360,20 -52,386,18');
  q.add(hoof, '196,392! 218,388! 236,424 232,432! 204,432!', '-62,374! -44,394! -30,416 -46,424 -68,402!');
  q.add(mane, '-196,-6 -226,-22 -262,-6 -284,50 -290,120 -318,196! -276,176 -266,206! -240,150 -234,90 -222,46 -206,22');
  q.add(of, '214,-168! 246,-158 272,-122 300,-78 326,-46 330,-26 318,-12 300,-10! 292,0 276,-6 262,-26 240,-40 224,-46! 210,-20 206,20 200,64 184,108 158,144 110,168 40,182 -40,180 -104,160! -150,186 -196,166 -226,112 -232,56 -214,12 -176,-12 -128,-12 -60,2 0,4 54,-10 92,-30 124,-76 156,-128 188,-162');
  q.add(dim(of), '110,168! 40,182 -40,180 -104,160! -96,132 -30,150 40,150 100,132', '224,-46! 210,-20 206,20 200,64 184,108 158,144! 168,84 180,30 186,-14 204,-52!');
  q.line(of, '-172,104,124 -176,184,74 -214,268,38 -226,340,24 -232,388,19', '142,116,84 196,186,50 212,232,38 176,300,22 158,328,18');
  q.add(hoof, '-242,386! -221,386! -206,424 -210,432! -242,432!', '166,316! 150,340! 132,358 118,344 146,312!');
  q.add(of, '204,-162! 206,-196 218,-208! 230,-186 226,-158!', '188,-156! 186,-188 196,-202! 210,-182 210,-156!');
  q.add(mane, '224,-186! 238,-172 240,-140! 226,-152 214,-154! 190,-138 172,-102! 184,-104! 156,-80 140,-48! 152,-50! 124,-26 104,-2! 112,-4! 84,14 62,-6! 66,-22 98,-44 126,-90 160,-142 196,-172');
};
const bridle = (q: Pen, of: Paper) => q.line(of, '232,-142,5 252,-86,5 264,-24,5', '272,-22,5 296,-46,5 314,-66,5');
/** What the leather is cut from, so that one sees it on that horse. */
const strapsOf = ({ of }: Coat): Paper => (of === COATS['black horse'].of ? HIDE : IRON);

/** The horse with its saddle, 458 from where one sits to the ground, and the reins from a hand to its mouth: for two who ride it together. */
export const mare = (coat?: string): { behind: (q: Pen) => void; reins: (q: Pen, from: [number, number]) => void } => {
  const of = COATS[coat ?? 'brown'] ?? COATS.brown;
  return {
    behind: (p) => p.at({ y: 26 }, (q) => { trotting(q, of); bridle(q, strapsOf(of)); q.add('#8e3b34', '-160,-2! -80,-2 -20,8 66,-12! 82,64! 60,88 -40,96 -150,84!').line(BRASS, '-152,74,5 -40,85,5 58,78,5 73,58,5').add(DEEP, '-66,-20! -46,-6 4,0 38,-10 52,-30! 62,-20 62,8! 50,46 14,60 -22,44 -40,14! -64,8!'); }),
    reins: (q, [x, y]) => void q.line(strapsOf(of), `${x},${y},4 ${(x + 268) / 2},${Math.max(y, 2) + 4},4 268,2,4`),
  };
};
/** In harness, for what is behind them: one, or two side by side. 0,0 is on the back, and they stand on the ground at 432. */
export const harnessed = (q: Pen, coat?: string, two = false): void => {
  const of = COATS[coat ?? 'brown'] ?? COATS.brown;
  if (two) q.at({ x: 42, y: -10 }, (r) => trotting(r, { ...of, of: of.far, far: of.far }));
  trotting(q, of);
  bridle(q, strapsOf(of));
  q.line(strapsOf(of), '-6,2,14 2,90,12 -4,182,12', '-230,72,9 -120,66,9 0,76,9').add('#8e3b34', '-34,-4! -4,6 30,-2! 34,30! 0,38 -36,30!');
  q.line(HIDE, '94,-52,18 132,6,24 176,42,24 204,46,18').line(BRASS, '120,-14,5 150,24,5 186,40,5');
};
/** Where the reins go to. */
export const MOUTH_OF_HORSE = [268, -24];
const horse: { behind: Draw; over: Draw } = {
  behind: (p, b, _ground, pose) => p.at({ y: 26, size: horseOf(b) }, (q) => {
    trotting(q, coatOf(pose));
    bridle(q, strapsOf(coatOf(pose)));
    q.add('second', '-96,-4! -20,8 66,-12! 82,64! 60,84 -40,90 -88,76!').add(DEEP, '-78,-22! -56,-8 0,0 38,-10 52,-30! 62,-20 62,8! 50,46 14,60 -22,44 -40,14! -76,10!');
  }),
  over: (p, b, _ground, pose) => {
    const k = horseOf(b);
    const [x, y] = [268 * k, 26 - 24 * k];
    const of = strapsOf(coatOf(pose));
    const [hx, hy] = [b.near.wrist[0] + 10, b.near.wrist[1] + 4];
    p.line(of, `${hx},${hy},4 ${(hx + x) / 2},${Math.max(hy, y) + 4},4 ${x},${y},4`);
    const [fx, fy] = b.legs[0].ankle;
    p.line(IRON, `${fx - 6},${fy + 18},6 ${fx + 26},${fy + 14},6`);
  },
};

const ASS: Paper = '#8d8279';
const ASS_FAR: Paper = '#665d57';
const MEAL: Paper = '#e6dac4';
/** At a walk, with a blanket for a saddle: the feet hang down nearly to the ground. 330 from where one sits to the ground. */
const donkey: { behind: Draw; over: Draw } = {
  behind: (p, b) => p.at({ y: 24, size: horseOf(b) }, (q) => {
    q.line(ASS_FAR, '132,100,66 156,180,36 158,240,27 184,304,18', '-126,100,92 -96,172,48 -112,236,29 -92,304,18');
    q.add(IRON, '172,300! 194,296! 208,326 204,330! 176,330!', '-104,300! -82,298! -68,326 -72,330! -100,330!');
    q.line(ASS_FAR, '-176,16,16 -204,50,12 -214,110,10 -212,150,10').add(IRON, '-220,136! -204,136! -196,176 -210,216! -228,178');
    q.add(ASS, '208,-134! 236,-136 262,-112 290,-66 318,-34 326,-14 316,4 294,8! 274,-2 250,-20 226,-30! 208,0 198,46 184,92 158,126 116,144 40,158 -50,156 -112,138! -150,146 -186,114 -200,64 -188,20 -154,-6 -100,-10 -40,2 20,2 66,-12 104,-38 150,-88 184,-124');
    q.add(MEAL, '-104,140! -30,142 60,144 118,143! 60,160 -40,160', '284,-74! 306,-50 326,-20 318,4 294,9! 276,0 268,-14! 282,-24 288,-46', '248,-96 256,-90 254,-80 244,-82');
    q.add(dim(ASS), '226,-30! 208,0 198,46 184,92 158,126! 164,70 178,10 200,-34!').dots(IRON, 6, [250, -90]).dots(ASS_FAR, 4, [314, -18]);
    q.line(ASS, '-154,84,98 -152,164,52 -186,234,30 -176,304,19', '124,96,72 122,178,38 106,240,27 98,304,18');
    q.add(IRON, '-188,300! -165,300! -150,326 -154,330! -186,330!', '87,300! 109,300! 122,326 118,330! 88,330!');
    // The dark cross over its shoulders, and the short mane.
    q.line(ASS_FAR, '84,-20,8 98,20,8 100,64,3').add(ASS_FAR, '206,-142! 214,-126! 186,-110 154,-70 112,-28 74,-8! 66,-20! 104,-48 146,-98 176,-132');
    q.add(ASS_FAR, '222,-128! 230,-170 250,-206 268,-222! 270,-190 258,-154 240,-126!');
    q.add(ASS, '200,-124! 188,-166 192,-212 206,-240! 224,-212 230,-168 226,-126!').add(MEAL, '208,-138! 202,-170 203,-202 207,-220! 215,-200 218,-168 216,-138!');
    q.line(IRON, '232,-122,5 248,-62,5 258,-20,5', '258,-34,5 280,-52,5 296,-70,5');
    q.add('#a8443a', '-92,-6! -20,6 62,-8! 78,84! -10,100 -96,92!').line(BRASS, '-92,72,7 -10,80,7 75,64,7', '-90,8,6 -20,18,6 63,5,6').line('#a8443a', ...[-86, -58, -30, -2, 26, 54].map((x) => `${x},84,5 ${x - 2},112,5`));
  }),
  over: (p, b) => {
    const k = horseOf(b);
    const [x, y] = [262 * k, 24 - 18 * k];
    const [hx, hy] = [b.near.wrist[0] + 10, b.near.wrist[1] + 4];
    p.line(IRON, `${hx},${hy},4 ${(hx + x) / 2},${Math.max(hy, y) + 6},4 ${x},${y},4`);
  },
};
const mount = (which: 'behind' | 'over'): Draw => (p, b, ground, pose) => (pose.mount === 'donkey' ? donkey : horse)[which](p, b, ground, pose);

const round = (r: number, cx = 0, cy = 0): string => Array.from({ length: 20 }, (_, n) => `${(cx + Math.cos((n * Math.PI) / 10) * r).toFixed(1)},${(cy + Math.sin((n * Math.PI) / 10) * r).toFixed(1)}`).join(' ');
/** From one side of the wheel to the other, so many times. */
const spokes = (r: number, wide: number, many: number, from = 10): string[] =>
  Array.from({ length: many }, (_, n) => { const a = ((from + (180 * n) / many) * Math.PI) / 180; const [c, s] = [Math.cos(a) * r, Math.sin(a) * r]; return `${-c},${-s},${wide} ${c},${s},${wide}`; });
const bicycle: Draw = (p, b) => p.at({ size: legsOf(b) }, (q) => {
  for (const x of [-80, 238]) q.at({ x, y: 226 }, (w) => {
    w.add('light', round(104)).line(STEEL, ...spokes(100, 2.5, 4));
    w.open(IRON, round(110), round(98)).dots(IRON, 8, [0, 0]);
  });
  q.line(GREEN, '60,238,9 -80,226,7', '14,64,8 -80,226,7', '4,34,9 60,238,10', '18,84,9 172,36,9', '178,70,10 60,238,10', '160,-6,10 176,52,11 196,122,9 218,184,7 238,226,6');
  q.line(IRON, '160,-6,9 156,-40,8 140,-54,8 112,-52,9').add(IRON, '-44,16! -20,18 14,14 40,20! 40,28 6,36 -30,36 -46,28');
  q.open(IRON, round(27, 60, 238), round(17, 60, 238));
  q.line(IRON, '62,186,7 60,290,7', '48,186,8 80,186,8');
});
const pedal: Draw = (p, b) => p.at({ size: legsOf(b) }, (q) => q.line(IRON, '44,292,8 80,292,8'));

const boat: { behind: Draw; over: Draw } = {
  behind: (p) => p.add(DEEP, '-236,-44! -120,-22 0,-16 140,-22 300,-66! 280,20! -200,20!'),
  over: (p, b) => {
    p.add(WOOD, '-240,-46! -130,-10 0,2 150,-8 304,-68! 294,-10 262,60 214,112 180,124! -170,124! -206,104 -232,30').add(dim(WOOD), '294,-10! 262,60 214,112 180,124! -170,124! -206,104 -222,62! -110,92 0,98 140,92 236,54');
    p.line(PALE, '-240,-40,11 -130,-4,11 0,8,11 150,-2,11 302,-60,11').line(DEEP, '-226,18,4 -120,48,4 0,56,4 150,48,4 278,4,4');
    const [x, y] = [(b.near.wrist[0] + b.far.wrist[0]) / 2 + 4, (b.near.wrist[1] + b.far.wrist[1]) / 2 + 2];
    const deg = (Math.atan2(4 - y, 138 - x) * 180) / Math.PI;
    p.at({ x, y, rot: deg }, (q) => q.line(PALE, '-34,0,10 40,0,9 190,0,10').add(PALE, '178,-5! 204,-17 276,-18! 280,0 276,18! 204,17 178,5!').line(WOOD, '208,0,3 270,0,3'));
    p.line(IRON, '126,-6,5 128,10,6 138,16,6 148,10,6 150,-8,5');
  },
};

const sea: Draw = (p) => {
  p.add(WATER, '-190,-26! -166,-40 -140,-34 -118,-48! -92,-38 -60,-36 -30,-52! 0,-38 40,-38 74,-54! 104,-40 150,-40 186,-54! 216,-40 256,-40 290,-52! 318,-36 344,-38 362,-22! 356,30 330,58 280,66! -120,66! -170,52 -188,20').add(dim(WATER), '-187,24! -120,40 -40,34 40,42 140,34 240,42 358,24! 330,58 280,66! -120,66! -170,52');
  p.line(FOAM, '-150,-12,3 -110,-20,6 -60,-10,6 -10,-18,3', '40,-10,3 90,-20,6 140,-10,6 190,-18,3', '230,-12,3 270,-20,6 320,-8,3', '-90,24,3 -40,16,6 20,26,3', '110,24,3 170,14,6 240,26,3');
  p.add(FOAM, '-128,-40! -140,-66 -128,-74 -118,-58! -110,-92 -96,-84 -98,-58! -80,-76 -70,-64 -78,-38! -100,-46');
};

/** The feet on a board above the ground, a large wheel beside the lap and a small one in front. */
const wheelchair: { behind: Draw; over: Draw } = {
  behind: (p, b, ground) => {
    const [k, top] = [legsOf(b), -b.build.torso + 30];
    const front = 84 * k;
    p.line(IRON, `-66,${ground - 90 * k},10 -70,20,10 -84,${top + 8},10 -92,${top - 8},10 -112,${top - 14},9 -128,${top - 14},9`).line(HIDE, `-110,${top - 14},15 -134,${top - 14},15`);
    p.add(HIDE, `-56,24! -60,-40 -70,${top + 6}! -86,${top + 4}! -84,-40 -76,24!`);
    p.line(IRON, `${front},34,9 ${front + 8},90,9 ${front + 24 * k},${ground - 34},9 ${front + 40 * k},${ground - 18},8 ${front + 104 * k},${ground - 20},9`);
    p.line(IRON, `${front - 6},34,9 ${front - 2},${ground - 62 * k},9 ${front - 14},${ground - 27 * k},8`).open(IRON, round(27 * k, front - 14, ground - 27 * k), round(15 * k, front - 14, ground - 27 * k)).dots(STEEL, 6, [front - 14, ground - 27 * k]);
    p.add(HIDE, `-78,22! ${front},22! ${front + 6},30 ${front},40! -78,40!`);
  },
  over: (p, b, ground) => {
    const [k, arm] = [legsOf(b), elbowOf(b) + 22];
    const r = 112 * k;
    p.line(IRON, `-78,${arm + 6},8 ${36 * k},${arm + 6},8 ${50 * k},${arm + 14},8 ${56 * k},28,8`).line(HIDE, `-62,${arm},13 ${34 * k},${arm},13`);
    p.at({ x: -34, y: ground - r }, (q) => {
      q.line(STEEL, ...spokes(r - 8, 3, 7, 4));
      q.open(IRON, round(r), round(r - 11)).open(STEEL, round(r - 19), round(r - 24)).dots(IRON, 15 * k, [0, 0]).dots(STEEL, 6 * k, [0, 0]);
    });
  },
};

/** A tourer with the hood down: from the chest up one sees who drives. */
const PAINTED: Record<string, [Paper, Paper]> = { red: ['#94343a', '#6f2229'], blue: ['#2f6068', '#20464d'] };
const oldCar: { behind: Draw; over: Draw } = {
  behind: (p, b) => p.at({ size: legsOf(b) }, (q) => {
    q.add(PALE, '-306,-62! -314,-96 -286,-116 -234,-118 -186,-104 -170,-62!').line(WOOD, '-300,-92,4 -240,-98,4 -182,-88,4', '-300,-78,4 -240,-82,4 -178,-74,4');
    q.add(HIDE, '-128,-50! -132,-110 -120,-142 -98,-146 -80,-132 -66,-50!').line(SEAM, '-118,-122,3 -112,-80,3 -108,-56,3');
    q.add(GLASS, '116,-78! 100,-196! 112,-197! 130,-78!').line(BRASS, '128,-74,7 110,-198,7');
    q.line(IRON, '88,-112,8 140,-66,8', '64,-162,10 88,-112,9 110,-66,10');
  }),
  over: (p, b, _ground, pose) => p.at({ size: legsOf(b) }, (q) => {
    const [paint, deep] = PAINTED[pose.coat ?? 'red'];
    q.add(paint, '-300,-64! -200,-78 -104,-80! -84,-62 -20,-58 60,-62 90,-86! 140,-90 260,-78 420,-60! 430,20 424,104! -290,104! -316,60 -318,-10');
    q.add(dim(paint), '-317,24! -100,34 100,34 430,24! 426,80! -300,80!').add(deep, '-318,78! -296,78! 420,78! 424,104! -290,104!').line(deep, '-86,-56,4 -88,10,4 -78,78,4', '94,-80,4 90,10,4 74,78,4', '142,-84,4 146,0,4 144,78,4', ...[0, 1, 2, 3, 4].map((n) => `${196 + n * 26},-34,6 ${194 + n * 26},24,6`));
    q.line(BRASS, '-70,-34,7 -42,-34,7', '-290,-54,3 -200,-67,3 -108,-70,3', '146,-76,3 260,-66,3 416,-50,3');
    q.add(STEEL, '418,-74! 440,-68! 446,20 440,100! 420,104!').line(STEEL, '430,-74,10 430,-88,12', '438,84,8 474,86,8').line(IRON, '474,66,10 474,108,10');
    for (const x of [-206, 334]) q.at({ x, y: 112 }, (w) => w.add(IRON, round(80)).add(MEAL, round(56)).line(deep, ...spokes(54, 7, 6, 0)).dots(BRASS, 15, [0, 0]));
    // The mudguards, and the board to step on between them.
    q.line(IRON, '446,122,8 436,66,18 400,26,24 346,10,26 288,24,24 252,66,18 222,124,14', '-318,108,8 -302,62,18 -262,24,24 -206,10,26 -150,24,24 -116,66,18 -92,124,14').line(IRON, '-98,126,13 228,126,13');
    q.line(BRASS, '404,-8,7 404,20,7').add(BRASS, '374,-24 388,-48 416,-54! 420,-54! 420,6! 416,6! 388,0').add(PAGE, '420,-56! 430,-40 430,-8 420,8!');
  }),
};

/** One of today, a small one: whoever drives it is seen through the window. */
const newCar: { behind: Draw; over: Draw } = {
  behind: (p, b) => p.at({ size: legsOf(b) }, (q) => {
    q.add(GLASS, '-336,-80! -258,-300 -188,-380 60,-384 136,-344 240,-90!');
    q.add('#4a5058', '-78,-60! -84,-250 -72,-272 -52,-268 -46,-240 -36,-60!').line(IRON, '76,-150,9 108,-74,9');
  }),
  over: (p, b, _ground, pose) => p.at({ size: legsOf(b) }, (q) => {
    const [paint, deep] = PAINTED[pose.coat ?? 'red'];
    q.open(paint, '-420,92! -430,20 -414,-74 -368,-108 -280,-318 -204,-404 -60,-420 80,-410 168,-370 286,-114 404,-88 452,-48 464,24 462,92!', '-88,-92! -88,-366! 54,-368 128,-340 236,-98!', '-330,-100! -250,-300 -188,-368 -116,-368! -116,-92!');
    q.add(dim(paint), '-429,16! -200,28 100,28 463,12! 462,66! -420,66!').add(deep, '-420,64! 462,64! 462,94! 440,110! -400,110! -420,94!').line(deep, '-101,-78,5 -101,60,5', '244,-88,5 226,-10,5 214,60,5', '-340,-72,4 -200,-60,4 0,-58,4 238,-70,4');
    q.line(STEEL, '-84,-34,8 -48,-34,8', '-292,-34,8 -256,-34,8').add(deep, '188,-122 212,-134 226,-122 222,-100 196,-98');
    q.add('#f2dfae', '398,-62 444,-40 456,-6! 420,-10 396,-34').add('#b8402f', '-428,-60! -398,-56 -396,-14 -430,-8!').line(STEEL, '430,40,14 468,40,14', '-436,40,14 -400,40,14');
    for (const x of [-262, 316]) q.at({ x, y: 64 }, (w) => w.add(deep, '-98,30! -92,-30 -56,-76 0,-92 56,-76 92,-30 98,30!').add(IRON, round(76)).add(STEEL, round(48)).line(IRON, ...spokes(46, 5, 9, 0.3)).dots(IRON, 11, [0, 0]));
  }),
};
/** A small one of our own time with large windows, all of them down: whoever drives it is seen from the waist up. */
const todaysCar: { behind: Draw; over: Draw } = {
  behind: (p, b) => p.at({ size: legsOf(b) }, (q) => {
    q.add('#c6dadd', '-268,-60! -246,-206 -192,-318! -40,-338 66,-328 100,-306! 206,-60!').add('#dfecec', '-220,-80! -176,-300! -142,-306! -186,-80!', '-160,-80! -118,-310! -104,-312! -146,-80!');
    // The seat behind them, the wheel before them, and the mirror.
    q.add('#3a3f4a', '-76,-40! -88,-200 -80,-226! -86,-262 -66,-274 -46,-262 -48,-228! -38,-200 -30,-40!').add('#525866', '-70,-60! -80,-196 -66,-214 -56,-196 -50,-60!').line('#3a3f4a', '84,-164,10 116,-96,10', '104,-126,10 150,-80,14').add('#3a3f4a', '92,-288! 122,-292! 124,-272! 96,-268!').line('#3a3f4a', '108,-304,5 108,-286,5');
  }),
  over: (p, b, _ground, pose) => p.at({ size: legsOf(b) }, (q) => {
    const [paint, deep, light]: Paper[] = pose.coat === 'blue' ? ['#2f7285', '#1f4d5c', '#5b9aa8'] : ['#a83a34', '#742623', '#cb6456'];
    const pillar = '#2b2f38';
    q.open(paint, '-334,104! -342,30 -330,-54 -306,-86! -272,-214 -216,-338 -140,-358! -30,-366 70,-354 124,-326! 222,-92! 316,-66 350,-28 358,40 354,104!', '-70,-64! -70,-322! 60,-318 94,-300! 196,-68!', '-94,-64! -94,-322! -190,-312! -240,-202 -266,-64!');
    q.line(pillar, '-82,-326,20 -82,-62,20').line(paint, '-82,-60,8 -82,-40,8');
    q.add(light, '-300,-78! -200,-66 0,-62 220,-84! 226,-74! 0,-48 -210,-52 -306,-66!').add(deep, '-340,30! -180,42 150,42 357,34! 354,104! -334,104!').line(deep, '-82,-46,4 -86,36,4', '206,-62,4 190,-6,4 184,36,4', '-262,-52,4 -250,-10,4').line(light, '-66,-20,8 -34,-20,8', '-246,-22,8 -214,-22,8');
    // The mirror outside, the lamps, the bumpers and the number.
    q.add(pillar, '196,-96! 214,-116 234,-106! 232,-84! 202,-80!').add('#f7e6b0', '282,-62! 330,-46 344,-22! 300,-26 278,-44').add('#d8574a', '-330,-60! -300,-70! -304,-20! -338,-14!').add('#2b2f38', '-340,62! -300,62! -300,84! -338,84!', '312,54! 357,54! 355,82! 312,82!').add(PAGE, '322,60! 352,60! 352,76! 322,76!');
    q.line(deep, '-44,-376,5 60,-370,5', '-40,-366,5 -40,-376,5', '54,-360,5 54,-370,5');
    for (const x of [-212, 238]) q.at({ x, y: 76 }, (w) => { w.add('#23262e', '-90,28! -84,-34 -50,-74 0,-88 50,-74 84,-34 90,28!').add(IRON, round(70)).add(STEEL, round(46)); w.add('#4a505c', ...[0, 1, 2, 3, 4].map((n) => { const a = (n * 72 * Math.PI) / 180; const at = (r: number, t: number) => `${(Math.cos(a + t) * r).toFixed(1)},${(Math.sin(a + t) * r).toFixed(1)}`; return `${at(14, 0)}! ${at(38, -0.42)} ${at(42, 0)} ${at(38, 0.42)}`; })).dots(STEEL, 9, [0, 0]); });
  }),
};
const carOf = (pose: Pose) => (pose.mount === 'today' ? todaysCar : pose.mount === 'modern' ? newCar : oldCar);
const car: { behind: Draw; over: Draw } = {
  behind: (p, b, ground, pose) => carOf(pose).behind(p, b, ground, pose),
  over: (p, b, ground, pose) => carOf(pose).over(p, b, ground, pose),
};

/** From the floor of the cart to the ground. */
export const CART = 128;
/** So large is the pony before the cart. */
const PONY = 0.78;
/** Two wheels and a box to sit on, and a pony in front of it. */
const cart: { behind: Draw; over: Draw } = {
  behind: (p, b, ground, pose) => {
    const k = legsOf(b);
    const floor = ground - CART * k;
    const coat = coatOf(pose);
    const straps = strapsOf(coat);
    p.at({ x: 432 * k, y: ground - 432 * PONY * k, size: PONY * k }, (q) => {
      trotting(q, coat);
      bridle(q, straps);
      q.line(straps, '-6,2,14 2,90,12 -4,182,12', '-230,72,9 -120,66,9 0,76,9').add('second', '-34,-4! -4,6 30,-2! 34,30! 0,38 -36,30!');
      q.line(HIDE, '94,-52,18 132,6,24 176,42,24 204,46,18').line(BRASS, '120,-14,5 150,24,5 186,40,5');
    });
    p.add(DEEP, `-120,${floor}! ${196 * k},${floor}! ${206 * k},${floor - 50 * k} ${226 * k},${floor - 96 * k}! ${236 * k},${floor - 90 * k}! ${218 * k},${floor - 40 * k} ${206 * k},${floor + 14}! -120,${floor + 14}!`);
  },
  over: (p, b, ground) => {
    const k = legsOf(b);
    const floor = ground - CART * k;
    // The reins lie over the back of the pony.
    const [mx, my] = [(432 + 268 * PONY) * k, ground - (432 + 24) * PONY * k];
    for (const [x, y] of [b.near.wrist, b.far.wrist]) p.line(IRON, `${x + 8},${y + 4},4 ${(x + mx) / 2 - 20},${Math.max(y, my) + 14},4 ${mx},${my},4`);
    p.line(PALE, `-60,${floor + 20},11 ${150 * k},${floor + 16},11 ${300 * k},${floor - 34 * k},10 ${430 * k},${floor - 72 * k},9 ${560 * k},${floor - 86 * k},8`);
    // The side of the box, high behind the back and low where one gets in.
    p.add(GREEN, `${-170 * k},${-52 * k}! ${-128 * k},${-50 * k} ${-96 * k},${-22 * k} ${-50 * k},0 ${10 * k},10 ${66 * k},14! ${58 * k},${floor - 60 * k} ${70 * k},${floor + 14}! ${-120 * k},${floor + 14}! ${-148 * k},${floor - 70 * k}`).add(dim(GREEN), `${-138 * k},${floor - 34 * k}! ${-20 * k},${floor - 26 * k} ${60 * k},${floor - 34 * k}! ${70 * k},${floor + 14}! ${-120 * k},${floor + 14}!`);
    p.line(BRASS, `${-158 * k},${-40 * k},4 ${-130 * k},${-37 * k},5 ${-100 * k},${-10 * k},5 ${-50 * k},14,5 ${10 * k},24,5 ${56 * k},26,4`);
    const r = 112 * k;
    p.at({ x: -42 * k, y: ground - r }, (q) => q.line(PALE, ...spokes(r - 6, 9, 6, 0)).open(PALE, round(r - 6), round(r - 20)).open(IRON, round(r), round(r - 7)).dots(DEEP, 19 * k, [0, 0]).dots(BRASS, 8 * k, [0, 0]));
  },
};

/** Where the ropes hang. */
const SWING = [-116, -496];
/** Ropes from the bough of an apple tree. */
const swing: { behind: Draw; over: Draw } = {
  behind: (p, _b, ground) => {
    p.add(BARK, `-306,${ground}! -276,${ground - 34} -262,40 -262,-160 -276,-330 -296,-470! -214,-480! -204,-330 -200,-160 -204,40 -196,${ground - 40} -160,${ground}!`).add(dim(BARK), `-214,-480! -204,-330 -200,-160 -204,40 -196,${ground - 40} -160,${ground}! -212,${ground}! -226,${ground - 60} -228,40 -224,-160 -230,-330`);
    p.line(BARK, '-226,-400,40 -150,-470,32 -40,-498,24 90,-500,14', '-244,-420,34 -316,-500,24 -372,-540,14');
    p.line(DEEP, `-262,${ground - 30},3 -250,40,5 -252,-90,3`, `-226,${ground - 60},3 -222,-60,5 -230,-240,3`);
    p.line(ROPE, `${SWING[0] + 14},${SWING[1]},6 34,22,6`);
    p.add(LEAVES, '-470,-520 -448,-588 -380,-622 -330,-668 -240,-690 -160,-676 -96,-692 -10,-668 34,-626 106,-606 146,-552 130,-506 80,-484 34,-500 -10,-482 -56,-500 -110,-476 -166,-492 -210,-458 -262,-478 -310,-452 -356,-478 -410,-460 -452,-482');
    p.add(dim(LEAVES), '130,-506! 80,-484 34,-500 -10,-482 -56,-500 -110,-476 -166,-492 -210,-458 -262,-478 -310,-452 -356,-478 -410,-460 -452,-482! -380,-498 -300,-486 -200,-496 -100,-510 0,-508 90,-512');
    p.add(LEAF, '-420,-566 -372,-606 -322,-592 -296,-622 -244,-606 -226,-566 -258,-540 -306,-552 -340,-528 -392,-532', '-150,-620 -100,-650 -44,-634 -26,-604 -62,-584 -112,-592', '-20,-560 26,-588 80,-568 96,-536 54,-524 8,-532', '-206,-516 -166,-540 -124,-522 -138,-502 -180,-496');
    p.dots(APPLE, 13, [-352, -500], [-268, -510], [-196, -586], [-86, -540], [4, -612], [84, -506], [-416, -506]);
  },
  over: (p) => {
    p.line(ROPE, `${SWING[0]},${SWING[1]},7 16,30,7`).dots(ROPE, 8, [18, 34]);
    p.at({ x: 4, y: 30, rot: -13 }, (q) => q.add(WOOD, '-52,-7! 56,-7! 56,7! -52,7!'));
  },
};

/** From the deck of the raft down. */
export const RAFT = 92;
/** Tree trunks tied together, with a small sail. */
const raft: { behind: Draw; over: Draw } = {
  behind: (p, b, ground) => {
    const k = legsOf(b);
    p.at({ y: ground, size: Math.max(0.8, k) }, (q) => {
      q.line(WOOD, '250,40,15 250,-180,13 252,-400,10').line(WOOD, '176,-352,10 330,-366,10');
      q.add(SAIL, '182,-346! 326,-360! 346,-290 342,-220 316,-138! 262,-122 194,-128! 214,-200 210,-280').add(dim(SAIL), '284,-356! 326,-360! 346,-290 342,-220 316,-138! 284,-128! 306,-210 304,-290').add(PAGE, '282,-226! 322,-230! 318,-188! 278,-186!').line(SAIL_SEAM, '218,-338,3 246,-250,4 234,-134,3', '286,-346,3 306,-250,4 284,-130,3').line(ROPE, '194,-130,4 236,-40,4 248,10,4', '316,-140,4 330,-50,4 322,8,4', '182,-350,3 60,-120,3 -190,4,3');
    });
  },
  over: (p, b, ground) => p.at({ y: ground, size: Math.max(0.8, legsOf(b)) }, (q) => {
    q.add(PALE, '-232,-2! 352,-2! 356,12! -236,12!');
    const at = Array.from({ length: 11 }, (_, n) => -206 + n * 53);
    q.add(WOOD, ...at.map((x) => round(28, x, 36))).add(PALE, ...at.map((x) => round(19, x, 36))).open(WOOD, round(12, at[0], 36), round(8, at[0], 36)).open(WOOD, round(12, at[1], 36), round(8, at[1], 36));
    q.line(ROPE, ...[-126, 86, 298].map((x) => `${x},-8,9 ${x + 2},56,9`));
    q.add(WATER, '-262,54! -236,42 -206,44 -184,34! -156,48 -112,48 -84,36! -52,50 -8,50 22,38! 54,52 98,50 124,38! 156,50 200,50 230,36! 258,48 300,48 326,36! 350,46 372,46 386,56! 372,78 330,92! -210,92! -250,78');
    q.line(FOAM, '-222,66,3 -180,58,6 -130,68,6 -90,62,3', '-30,70,3 20,62,6 70,72,3', '130,66,3 180,60,6 230,70,3', '280,66,3 316,62,5 346,68,3');
  }),
};

export const RIDES: Record<string, { behind?: Draw; over?: Draw }> = {
  horse: { behind: mount('behind'), over: mount('over') }, bicycle: { behind: bicycle, over: pedal }, boat, sea: { over: sea }, wheelchair, car, cart, swing, raft,
};
