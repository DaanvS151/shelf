/** What somebody sits on, lies in or rides, drawn along with them. `behind` goes first, `over` comes over the lap. 0,0 is between the hips. */
import type { Body, Leg, Point } from './body';
import type { Pose } from './pose';
import type { Paper, Pen } from './shape';

const WOOD: Paper = '#7a5233';
const DEEP: Paper = '#54331f';
const PALE: Paper = '#b98a55';
const BRASS: Paper = '#d3a13a';
const HIDE: Paper = '#a35f38';
const SEAM: Paper = '#cb8f5e';
const IRON: Paper = 'dark';
const STEEL: Paper = '#9aa3ab';
const COPPER: Paper = '#b9653a';
const VELVET: Paper = '#8e2436';
const PAGE: Paper = 'light';
const HORSE: Paper = '#8a5230';
const GREEN: Paper = '#2f5b45';
const WATER: Paper = '#3d7c8c';
const FOAM: Paper = '#b9dcda';

/** Next to a grown-up man: the legs of a child are shorter, and so is the chair. */
const legsOf = (b: Body) => (b.build.thigh + b.build.shin) / 290;
/** Where the elbows are when they hang down: as high as a table. */
const elbowOf = (b: Body) => -(b.build.torso - 38) + b.build.arm;
/** A child rides a pony, but not a dog. */
const horseOf = (b: Body) => Math.max(1, 0.78 / b.build.high);

/** The leg so bent that the ankle is there, the knee to the front. */
function step(l: Leg, to: Point, { thigh, shin }: { thigh: number; shin: number }): void {
  const [dx, dy] = [to[0] - l.hip[0], to[1] - l.hip[1]];
  const far = Math.min(thigh + shin - 1, Math.hypot(dx, dy));
  const up = Math.atan2(dx, dy) + Math.acos((thigh * thigh + far * far - shin * shin) / (2 * thigh * far));
  l.knee = [l.hip[0] + Math.sin(up) * thigh, l.hip[1] + Math.cos(up) * thigh];
  const low = Math.atan2(to[0] - l.knee[0], to[1] - l.knee[1]);
  l.ankle = [l.knee[0] + Math.sin(low) * shin, l.knee[1] + Math.cos(low) * shin];
  l.bend = [(up * 180) / Math.PI, (low * 180) / Math.PI];
}

/** Puts the feet where they belong, and says how far down the ground is. */
export function standsOn(pose: Pose, b: Body): number {
  const k = legsOf(b);
  if (pose.seat === 'bicycle') {
    step(b.legs[0], [48 * k, 274 * k], b.build);
    step(b.legs[1], [58 * k, 172 * k], b.build);
    return 336 * k;
  }
  if (pose.seat === 'bed') return 136;
  if (pose.seat === 'boat') {
    // The boat hides them, and a skirt doesn't hang out of it.
    for (const l of b.legs) Object.assign(l, { knee: [124 * k, 26], ankle: [126 * k, 84], bend: [80, -2] });
    return 124;
  }
  if (pose.seat === 'sea') return 66;
  if (pose.seat === 'horse') return 26 + 432 * horseOf(b);
  const [near, far] = b.legs;
  return Math.max(near.ankle[1] + 14, far.ankle[1] + 14, near.knee[1] + 21, far.knee[1] + 21, pose.seat ? -999 : 27) + (pose.seat === 'throne' ? 24 : 0);
}
/** Which legs one sees: the blanket, the boat and the horse are in front of the others. */
export const seenLegs = (pose: Pose): (0 | 1)[] => (pose.seat === 'bed' || pose.seat === 'boat' || pose.seat === 'sea' ? [] : pose.seat === 'horse' ? [0] : [1, 0]);

type Draw = (p: Pen, b: Body, ground: number, pose: Pose) => void;

const chair: Draw = (p, b, ground) => {
  const top = -b.build.torso + 44;
  p.line(WOOD, `-84,${top - 12},8 -80,${top + 4},13 -66,-50,12 -60,30,13 -72,${ground - 4},9`);
  p.add(WOOD, `-72,22! 60,22! 66,28 60,40! -68,40!`);
  p.line(WOOD, `52,34,13 56,${ground - 4},9`, `-62,${ground - 74},7 54,${ground - 74},7`);
};
const stool: Draw = (p, _b, ground) => {
  p.add(VELVET, '-58,24! 50,24! 58,34 50,44! -58,44! -66,34').add(DEEP, '-54,44! 46,44! 42,54! -50,54!', `-10,50! 2,50! 6,90 2,${ground - 40}! -10,${ground - 40}! -14,90`);
  p.line(DEEP, `-4,${ground - 60},9 -40,${ground - 26},8 -58,${ground - 4},8`, `-4,${ground - 60},9 32,${ground - 26},8 50,${ground - 4},8`);
};

const table: Draw = (p, b, ground, pose) => {
  const [k, top] = [legsOf(b), elbowOf(b) + 14];
  const [from, to] = [68, 306 * k];
  const foot = 236 * k;
  p.add(WOOD, `${foot - 11},${top + 10}! ${foot + 11},${top + 10}! ${foot + 9},${top + 60} ${foot + 15},${top + 110} ${foot + 7},${ground - 70} ${foot + 10},${ground - 44}! ${foot - 10},${ground - 44}! ${foot - 7},${ground - 70} ${foot - 15},${top + 110} ${foot - 9},${top + 60}`);
  p.line(WOOD, `${foot},${ground - 58},12 ${foot + 30},${ground - 32},10 ${foot + 54},${ground - 5},9`, `${foot},${ground - 58},12 ${foot - 30},${ground - 32},10 ${foot - 54},${ground - 5},9`);
  p.add(WOOD, `${from},${top}! ${to},${top}! ${to + 6},${top + 6} ${to},${top + 13}! ${from},${top + 13}! ${from - 6},${top + 6}`);
  if (pose.by === 'plate') {
    p.at({ x: 176 * k, y: top }, (q) => q.add(WOOD, '-30,-8! -26,-22 -8,-30 8,-22! 10,-8!').add('#4f7f4a', '4,-8! 4,-20 16,-26 30,-18 32,-8!').add('light', '-52,-10! 52,-10! 44,-2 24,1! -24,1! -44,-2'));
    p.at({ x: 262 * k, y: top }, (q) => b.build.high < 0.8 ? q.add('light', '-14,-36! 14,-36! 11,0! -11,0!') : q.add('light', '-14,-48! 14,-48! 12,-26 3,-17! 3,-4! 13,0! -13,0! -3,-4! -3,-17! -12,-26').add(VELVET, '-12,-38! 12,-38! 10,-27 0,-20 -10,-27'));
  }
  if (pose.by === 'paper') {
    p.at({ x: 172 * k, y: top }, (q) => q.add(PAGE, '-66,1! 34,1! 58,-20! -38,-20!').line('dark', '-34,-14,2.5 44,-14,2.5', '-42,-8,2.5 36,-8,2.5', '-24,-3,2.5 4,-3,2.5'));
    p.at({ x: 268 * k, y: top }, (q) => q.add(IRON, '-7,-26! 7,-26! 7,-20! 17,-12 17,0! -17,0! -17,-12 -7,-20!'));
  }
};

const armchair: { behind: Draw; over: Draw } = {
  behind: (p, b, ground) => {
    const top = -b.build.torso;
    const to = 88 * legsOf(b);
    p.line(DEEP, `-84,${ground - 40},16 -92,${ground - 4},9`, `${to - 12},${ground - 40},16 ${to - 6},${ground - 4},9`);
    p.add(HIDE, `-50,${ground - 40}! -96,${ground - 34}! -100,40 -110,-60 -122,${top + 50} -130,${top - 16} -120,${top - 50} -92,${top - 58} -66,${top - 38} -34,${top - 6} -22,${top + 40} -36,${top + 86} -54,${top + 120} -50,30!`);
    p.line(SEAM, `-108,${top - 28},3 -106,${top + 40},4 -92,-40,3`);
  },
  over: (p, b, ground) => {
    const [top, to] = [elbowOf(b) + 16, 88 * legsOf(b)];
    p.add(HIDE, `-96,${top + 34} -84,${top + 8} -40,${top + 6} ${to - 40},${top + 2} ${to - 6},${top - 8} ${to + 14},${top + 6} ${to + 12},${top + 28} ${to},${top + 40}! ${to + 1},120 ${to + 2},${ground - 30}! -96,${ground - 30}! -98,60`);
    p.line(SEAM, `-78,${top + 32},3 -10,${top + 30},4 ${to - 34},${top + 24},4 ${to - 14},${top + 6},3`, `${to - 22},${top + 40},3 ${to - 20},100,5 ${to - 18},${ground - 38},3`).dots(SEAM, 5, [to - 1, top + 14]);
  },
};
const throne: { behind: Draw; over: Draw } = {
  behind: (p, b, ground) => {
    const top = -b.build.torso - 78 * b.build.head;
    p.add(WOOD, `-126,${ground - 20}! -126,${top}! -112,${top - 6} -90,${top - 40} -66,${top - 62}! -42,${top - 40} -20,${top - 6} -6,${top}! -6,30! -40,${ground - 20}!`);
    p.add(VELVET, `-108,30! -108,${top + 22}! -92,${top + 2} -66,${top - 26}! -40,${top + 2} -24,${top + 22}! -24,30!`);
    p.add(BRASS, `-66,${top - 108}! -53,${top - 80} -66,${top - 52}! -79,${top - 80}`).dots(BRASS, 13, [-118, top - 12]);
    p.add(VELVET, `-100,50! ${80 * legsOf(b)},50! ${80 * legsOf(b)},${ground - 30}! -100,${ground - 30}!`);
    p.add(WOOD, `-148,${ground - 23}! ${226 * legsOf(b)},${ground - 23}! ${236 * legsOf(b)},${ground}! -160,${ground}!`);
  },
  over: (p, b, ground) => {
    const [top, to] = [elbowOf(b) + 15, 90 * legsOf(b)];
    p.open(WOOD, `-112,${top}! ${to},${top}! ${to + 4},${top + 8} ${to},${top + 16}! ${to - 14},${top + 18}! ${to - 14},26! ${to},30! ${to},${ground - 23}! -112,${ground - 23}!`, `-92,${top + 18}! ${to - 30},${top + 18}! ${to - 30},26! -92,26!`, `-90,${ground - 42}! -90,140 -58,84 -11,60! ${to - 58},84 ${to - 22},140 ${to - 22},${ground - 42}!`);
    p.line(BRASS, `-108,36,7 ${to - 4},36,7`).dots(BRASS, 14, [to + 2, top + 7]);
  },
};

/** From the head to the foot of the bed. */
const bedOf = (b: Body): [number, number] => [b.head.x! - (b.pose.lean! < -80 ? 66 : 74), b.legs[0].ankle[0] + 36];
/** Where a stick leans that somebody in bed can't hold. */
export const besideBed = (b: Body) => bedOf(b)[1] + 36;
const bed: { behind: Draw; over: Draw } = {
  behind: (p, b, ground, pose) => {
    const [from, to] = bedOf(b);
    const flat = pose.lean! < -80;
    const soft = flat ? 32 : 22;
    p.add(WOOD, `${from - 16},-136! ${from - 21},-152 ${from - 8},-166 ${from + 5},-152 ${from},-136! ${from},${ground}! ${from - 16},${ground}!`, `${to},-42! ${to - 5},-56 ${to + 7},-68 ${to + 19},-56 ${to + 14},-42! ${to + 14},${ground}! ${to},${ground}!`, `${from - 4},54! ${to + 4},54! ${to + 4},78! ${from - 4},78!`);
    p.add('light', `${from},${soft}! ${to},${soft}! ${to},57! ${from},57!`);
    if (flat) p.add('light', `${from + 2},36! ${from + 2},6 ${from + 22},-8 ${from + 60},4 ${from + 104},4 ${from + 126},36!`).line('second', `${from + 10},36,3 ${from + 70},33,3 ${from + 124},36,3`);
    else p.add('light', `${from + 2},22! ${from + 4},-40 ${from + 30},-92 ${from + 62},-86 ${from + 96},-10 ${from + 104},22!`);
  },
  over: (p, b, _ground, pose) => {
    const [, to] = bedOf(b);
    if (pose.lean! < -80) {
      const up = -b.build.torso + 66;
      p.add('second', `${up + 6},40! ${up - 4},-10 ${up + 6},-60! ${up + 50},-64 -40,-54 40,-48 ${to - 70},-38 ${to - 40},-62 ${to - 14},-66 ${to - 2},-30! ${to + 2},52! 60,58 ${up + 20},54!`);
      p.add('light', `${up + 10},48! ${up - 12},-8 ${up + 2},-62! ${up + 26},-65! ${up + 20},-10 ${up + 36},53!`).fold('main', `-10,-46,2 14,0,4 8,54,6`, `${to - 96},-36,2 ${to - 72},4,4 ${to - 80},52,7`);
    } else p.add('second', `-46,24! -30,-26 20,-40 110,-42 ${to - 40},-36 ${to - 14},-52 ${to},-20! ${to + 2},48! 100,54 -44,50!`).add('light', '-50,34! -34,-30 -8,-42! 10,-40! -10,-20 -22,38!').fold('main', `40,-34,2 60,0,4 56,50,6`, `150,-36,2 176,0,4 168,52,7`);
  },
};

/** At a trot: drawn from where one sits, 432 to the ground. */
const horse: { behind: Draw; over: Draw } = {
  behind: (p, b) => p.at({ y: 26, size: horseOf(b) }, (q) => {
    q.line(DEEP, '150,120,78 176,206,42 176,262,36 188,350,22 206,396,18', '-128,120,110 -98,196,60 -112,282,36 -78,360,20 -52,386,18');
    q.add(IRON, '196,392! 218,388! 236,424 232,432! 204,432!', '-62,374! -44,394! -30,416 -46,424 -68,402!');
    q.add(IRON, '-196,-6 -226,-22 -262,-6 -284,50 -290,120 -318,196! -276,176 -266,206! -240,150 -234,90 -222,46 -206,22');
    q.add(HORSE, '214,-168! 246,-158 272,-122 300,-78 326,-46 330,-26 318,-12 300,-10! 292,0 276,-6 262,-26 240,-40 224,-46! 210,-20 206,20 200,64 184,108 158,144 110,168 40,182 -40,180 -104,160! -150,186 -196,166 -226,112 -232,56 -214,12 -176,-12 -128,-12 -60,2 0,4 54,-10 92,-30 124,-76 156,-128 188,-162');
    q.line(HORSE, '-172,104,124 -176,184,74 -214,268,38 -226,340,24 -232,388,19', '142,116,84 196,186,50 212,232,38 176,300,22 158,328,18');
    q.add(IRON, '-242,386! -221,386! -206,424 -210,432! -242,432!', '166,316! 150,340! 132,358 118,344 146,312!');
    q.add(HORSE, '204,-162! 206,-196 218,-208! 230,-186 226,-158!', '188,-156! 186,-188 196,-202! 210,-182 210,-156!');
    q.add(IRON, '224,-186! 238,-172 240,-140! 226,-152 214,-154! 190,-138 172,-102! 184,-104! 156,-80 140,-48! 152,-50! 124,-26 104,-2! 112,-4! 84,14 62,-6! 66,-22 98,-44 126,-90 160,-142 196,-172');
    q.line(IRON, '232,-142,5 252,-86,5 264,-24,5', '272,-22,5 296,-46,5 314,-66,5');
    q.add('second', '-96,-4! -20,8 66,-12! 82,64! 60,84 -40,90 -88,76!').add(DEEP, '-78,-22! -56,-8 0,0 38,-10 52,-30! 62,-20 62,8! 50,46 14,60 -22,44 -40,14! -76,10!');
  }),
  over: (p, b) => {
    const k = horseOf(b);
    const [x, y] = [268 * k, 26 - 24 * k];
    const [hx, hy] = [b.near.wrist[0] + 10, b.near.wrist[1] + 4];
    p.line(IRON, `${hx},${hy},4 ${(hx + x) / 2},${Math.max(hy, y) + 4},4 ${x},${y},4`);
    const [fx, fy] = b.legs[0].ankle;
    p.line(IRON, `${fx - 6},${fy + 18},6 ${fx + 26},${fy + 14},6`);
  },
};

const round = (r: number): string => Array.from({ length: 20 }, (_, n) => `${(Math.cos((n * Math.PI) / 10) * r).toFixed(1)},${(Math.sin((n * Math.PI) / 10) * r).toFixed(1)}`).join(' ');
const bicycle: Draw = (p, b) => p.at({ size: legsOf(b) }, (q) => {
  for (const x of [-80, 238]) q.at({ x, y: 226 }, (w) => {
    w.add('light', round(104)).line(STEEL, ...[10, 55, 100, 145].map((a) => { const [c, s] = [Math.cos((a * Math.PI) / 180) * 100, Math.sin((a * Math.PI) / 180) * 100]; return `${-c},${-s},2.5 ${c},${s},2.5`; }));
    w.open(IRON, round(110), round(98)).dots(IRON, 8, [0, 0]);
  });
  q.line(GREEN, '60,238,9 -80,226,7', '14,64,8 -80,226,7', '4,34,9 60,238,10', '18,84,9 172,36,9', '178,70,10 60,238,10', '160,-6,10 176,52,11 196,122,9 218,184,7 238,226,6');
  q.line(IRON, '160,-6,9 156,-40,8 140,-54,8 112,-52,9').add(IRON, '-44,16! -20,18 14,14 40,20! 40,28 6,36 -30,36 -46,28');
  q.open(IRON, round(27).split(' ').map((w) => { const [x, y] = w.split(',').map(Number); return `${x + 60},${y + 238}`; }).join(' '), round(17).split(' ').map((w) => { const [x, y] = w.split(',').map(Number); return `${x + 60},${y + 238}`; }).join(' '));
  q.line(IRON, '62,186,7 60,290,7', '48,186,8 80,186,8');
});
const pedal: Draw = (p, b) => p.at({ size: legsOf(b) }, (q) => q.line(IRON, '44,292,8 80,292,8'));

const boat: { behind: Draw; over: Draw } = {
  behind: (p) => p.add(DEEP, '-236,-44! -120,-22 0,-16 140,-22 300,-66! 280,20! -200,20!'),
  over: (p, b) => {
    p.add(WOOD, '-240,-46! -130,-10 0,2 150,-8 304,-68! 294,-10 262,60 214,112 180,124! -170,124! -206,104 -232,30');
    p.line(PALE, '-240,-40,11 -130,-4,11 0,8,11 150,-2,11 302,-60,11').line(DEEP, '-226,18,4 -120,48,4 0,56,4 150,48,4 278,4,4', '-210,62,4 -110,86,4 0,92,4 140,86,4 250,52,4');
    const [x, y] = [(b.near.wrist[0] + b.far.wrist[0]) / 2 + 4, (b.near.wrist[1] + b.far.wrist[1]) / 2 + 2];
    const deg = (Math.atan2(4 - y, 138 - x) * 180) / Math.PI;
    p.at({ x, y, rot: deg }, (q) => q.line(PALE, '-34,0,10 40,0,9 190,0,10').add(PALE, '178,-5! 204,-17 276,-18! 280,0 276,18! 204,17 178,5!').line(WOOD, '208,0,3 270,0,3'));
    p.line(IRON, '126,-6,5 128,10,6 138,16,6 148,10,6 150,-8,5');
  },
};

const sea: Draw = (p) => {
  p.add(WATER, '-190,-26! -166,-40 -140,-34 -118,-48! -92,-38 -60,-36 -30,-52! 0,-38 40,-38 74,-54! 104,-40 150,-40 186,-54! 216,-40 256,-40 290,-52! 318,-36 344,-38 362,-22! 356,30 330,58 280,66! -120,66! -170,52 -188,20');
  p.line(FOAM, '-150,-12,3 -110,-20,6 -60,-10,6 -10,-18,3', '40,-10,3 90,-20,6 140,-10,6 190,-18,3', '230,-12,3 270,-20,6 320,-8,3', '-90,24,3 -40,16,6 20,26,3', '110,24,3 170,14,6 240,26,3');
  p.add(FOAM, '-128,-40! -140,-66 -128,-74 -118,-58! -110,-92 -96,-84 -98,-58! -80,-76 -70,-64 -78,-38! -100,-46');
};

const pot: Draw = (p, b) => p.at({ x: b.far.wrist[0] - 4, y: b.far.wrist[1] + 116 }, (q) => {
  q.add('light', '-26,-86! -34,-108 -20,-126 -28,-150! -10,-128 -22,-108 -14,-86!', '30,-86! 22,-106 34,-122 28,-142! 44,-120 32,-104 40,-86!');
  q.add(COPPER, '-56,-64! 56,-64! 54,-18 40,0! -40,0! -54,-18').add(COPPER, '-76,-52! -56,-54! -56,-44! -76,-42!', '56,-54! 76,-52! 76,-42! 56,-44!').add(STEEL, '-60,-70! 60,-70! 60,-60! -60,-60!');
});
const stove: Draw = (p, b, ground) => {
  const [x, y] = [b.far.wrist[0] - 4, b.far.wrist[1] + 116];
  p.add(IRON, `${x + 70},${y + 4}! ${x + 70},${y - 190}! ${x + 94},${y - 190}! ${x + 94},${y + 4}!`, `${x + 64},${y - 176}! ${x + 100},${y - 176}! ${x + 100},${y - 164}! ${x + 64},${y - 164}!`);
  p.add(IRON, `${x - 88},${y}! ${x + 112},${y}! ${x + 116},${y + 14}! ${x - 92},${y + 14}!`, `${x - 80},${y + 10}! ${x + 104},${y + 10}! ${x + 104},${ground - 34}! ${x - 80},${ground - 34}!`, `${x - 80},${ground - 40}! ${x - 52},${ground - 40}! ${x - 66},${ground - 20} ${x - 72},${ground}! ${x - 92},${ground}! ${x - 82},${ground - 20}`, `${x + 104},${ground - 40}! ${x + 76},${ground - 40}! ${x + 90},${ground - 20} ${x + 96},${ground}! ${x + 116},${ground}! ${x + 106},${ground - 20}`);
  p.line(BRASS, `${x - 84},${y + 30},6 ${x + 108},${y + 30},6`);
  p.open(BRASS, `${x - 62},${y + 50}! ${x + 24},${y + 50}! ${x + 24},${ground - 52}! ${x - 62},${ground - 52}!`, `${x - 58},${y + 54}! ${x + 20},${y + 54}! ${x + 20},${ground - 56}! ${x - 58},${ground - 56}!`);
  p.add('#e07a2c', `${x + 44},${y + 58}! ${x + 88},${y + 58}! ${x + 88},${y + 96}! ${x + 44},${y + 96}!`).add(BRASS, `${x + 52},${y + 96}! ${x + 54},${y + 80} ${x + 62},${y + 68}! ${x + 68},${y + 82} ${x + 76},${y + 74}! ${x + 80},${y + 96}!`).line(BRASS, `${x - 36},${y + 72},6 ${x - 2},${y + 72},6`);
};

const piano: Draw = (p, b, ground) => p.at({ x: 118 * legsOf(b), y: elbowOf(b) + 16 }, (q) => {
  const low = ground - (elbowOf(b) + 16);
  // The lid stands open, as one sees it from the hall.
  q.add(DEEP, '64,2! 70,-196! 120,-196 156,-150 206,-128 262,-124 304,-96 312,-60 306,2!', '-6,8! 0,2! 48,2! 50,-14! 292,-14! 314,-4 318,20 306,42! 0,42! -6,34!');
  q.add(DEEP, `18,36! 38,36! 34,${low - 14}! 22,${low - 14}!`, `256,36! 278,36! 272,${low - 14}! 262,${low - 14}!`, `92,36! 100,36! 100,${low - 26}! 92,${low - 26}!`, `112,36! 120,36! 120,${low - 26}! 112,${low - 26}!`).line(DEEP, `74,${low - 20},7 124,${low - 24},9`);
  q.add(PAGE, '58,-15! 34,-94! 52,-98! 76,-15!', '-10,0! 46,0! 46,11! -10,11!');
  q.line(BRASS, '196,-14,6 176,-124,5', '60,2,3 300,2,3').dots(BRASS, 8, [28, low - 8], [267, low - 8]);
});

const THINGS: Record<string, { behind?: Draw; over?: Draw }> = {
  chair: { behind: chair }, table: { behind: chair, over: table }, armchair, throne, bed, horse, boat, sea: { over: sea },
  bicycle: { behind: bicycle, over: pedal }, piano: { behind: stool, over: piano }, stove: { behind: stove, over: pot },
};
export function furniture(p: Pen, pose: Pose, b: Body, ground: number, when: 'behind' | 'over'): void {
  for (const name of [pose.seat, pose.by]) if (name) THINGS[name]?.[when]?.(p, b, ground, pose);
}
