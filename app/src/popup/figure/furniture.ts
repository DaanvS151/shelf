/** What somebody sits on, lies in or works at, drawn along with them. `behind` goes first, `over` comes over the lap. 0,0 is between the hips. */
import type { Body, Leg, Point } from './body';
import type { Pose } from './pose';
import { BRASS, CART, COPPER, DEEP, elbowOf, GREEN, HIDE, horseOf, IRON, legsOf, PAGE, PALE, RAFT, RIDES, SEAM, STEEL, VELVET, WOOD, type Draw } from './rides';
import { dim, lit, type Paper, type Pen } from './shape';
import { ABOARD } from './aboard';
import { TALES } from './tales';
import { dropOf, lowOf, STANDS } from './stands';

const HIGH = { ...ABOARD, ...TALES };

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
  if (pose.seat === 'horse') return pose.mount === 'donkey' ? 24 + 330 * horseOf(b) : 26 + 432 * horseOf(b);
  if (pose.seat === 'car') {
    for (const l of b.legs) Object.assign(l, { knee: [96 * k, 10], ankle: [100 * k, 80], bend: [84, -2] });
    return (pose.mount === 'today' ? 146 : pose.mount === 'modern' ? 140 : 192) * k;
  }
  if (pose.seat === 'bath') return 112;
  if (pose.seat === 'swing') return 236;
  if (pose.by === 'ladder') { step(b.legs[0], [-4 * k, 284 * k], b.build); step(b.legs[1], [26 * k, 222 * k], b.build); }
  const low = HIGH[pose.by ?? '']?.low?.(b) ?? lowOf(pose, b);
  if (low !== undefined) return low;
  if (pose.by === 'raft') {
    // The feet flat on the deck, and the knees up.
    step(b.legs[0], [152 * k, 20], b.build);
    step(b.legs[1], [178 * k, 20], b.build);
    return 34;
  }
  const [near, far] = b.legs;
  return Math.max(near.ankle[1] + 14, far.ankle[1] + 14, near.knee[1] + 21, far.knee[1] + 21, pose.seat ? -999 : 27) + (pose.seat === 'throne' ? 24 : pose.seat === 'wheelchair' ? 26 : pose.seat === 'cart' ? CART * k : pose.seat === 'rock' ? 46 : 0);
}
/** How far the ground is under what they have their feet on. */
export const under = (pose: Pose, b: Body): number => (pose.by === 'raft' ? RAFT * Math.max(0.8, legsOf(b)) : (HIGH[pose.by ?? '']?.drop?.(b) ?? dropOf(pose, b)));
/** Which legs one sees: the blanket, the boat, the car and the horse are in front of the others. */
export const seenLegs = (pose: Pose): (0 | 1)[] => (pose.sunk || ['bed', 'boat', 'sea', 'car'].includes(pose.seat ?? '') ? [] : pose.seat === 'bath' ? [1] : pose.seat === 'horse' || pose.astride ? [0] : [1, 0]);

const chair: Draw = (p, b, ground) => {
  const top = -b.build.torso + 44;
  p.line(WOOD, `-84,${top - 12},8 -80,${top + 4},13 -66,-50,12 -60,30,13 -72,${ground - 4},9`);
  p.line(dim(WOOD), `-62,${ground - 74},7 54,${ground - 74},7`).line(WOOD, `52,34,13 56,${ground - 4},9`);
  p.add(WOOD, `-72,22! 60,22! 66,28 60,40! -68,40!`).add(dim(WOOD), '-69,34! 63,34! 60,40! -68,40!');
};
const stool: Draw = (p, _b, ground) => {
  p.add(VELVET, '-58,24! 50,24! 58,34 50,44! -58,44! -66,34').add(dim(VELVET), '-63,37! 55,37! 50,44! -58,44!').add(DEEP, '-54,44! 46,44! 42,54! -50,54!', `-10,50! 2,50! 6,90 2,${ground - 40}! -10,${ground - 40}! -14,90`);
  p.line(DEEP, `-4,${ground - 60},9 -40,${ground - 26},8 -58,${ground - 4},8`, `-4,${ground - 60},9 32,${ground - 26},8 50,${ground - 4},8`);
};

/** Painted metal, not quite black. */
const TIN: Paper = '#3c4a50';
const table: Draw = (p, b, ground, pose) => {
  const [k, top] = [legsOf(b), elbowOf(b) + 14];
  const [from, to] = [68, 306 * k];
  const foot = 236 * k;
  p.add(WOOD, `${foot - 11},${top + 10}! ${foot + 11},${top + 10}! ${foot + 9},${top + 60} ${foot + 15},${top + 110} ${foot + 7},${ground - 70} ${foot + 10},${ground - 44}! ${foot - 10},${ground - 44}! ${foot - 7},${ground - 70} ${foot - 15},${top + 110} ${foot - 9},${top + 60}`);
  p.line(WOOD, `${foot},${ground - 58},12 ${foot + 30},${ground - 32},10 ${foot + 54},${ground - 5},9`, `${foot},${ground - 58},12 ${foot - 30},${ground - 32},10 ${foot - 54},${ground - 5},9`);
  p.add(WOOD, `${from},${top}! ${to},${top}! ${to + 6},${top + 6} ${to},${top + 13}! ${from},${top + 13}! ${from - 6},${top + 6}`).add(dim(WOOD), `${from - 3},${top + 9}! ${to + 3},${top + 9}! ${to},${top + 14}! ${from},${top + 14}!`, `${foot + 1},${top + 14}! ${foot + 11},${top + 14}! ${foot + 9},${top + 60} ${foot + 15},${top + 110} ${foot + 7},${ground - 70} ${foot + 9},${ground - 46}! ${foot + 1},${ground - 46}! ${foot + 1},${ground - 70} ${foot + 5},${top + 110} ${foot + 1},${top + 60}`);
  if (pose.by === 'plate') {
    p.at({ x: 176 * k, y: top }, (q) => q.add(WOOD, '-30,-8! -26,-22 -8,-30 8,-22! 10,-8!').add('#4f7f4a', '4,-8! 4,-20 16,-26 30,-18 32,-8!').add('light', '-52,-10! 52,-10! 44,-2 24,1! -24,1! -44,-2'));
    p.at({ x: 262 * k, y: top }, (q) => b.build.high < 0.8 ? q.add('light', '-14,-36! 14,-36! 11,0! -11,0!') : q.add('light', '-14,-48! 14,-48! 12,-26 3,-17! 3,-4! 13,0! -13,0! -3,-4! -3,-17! -12,-26').add(VELVET, '-12,-38! 12,-38! 10,-27 0,-20 -10,-27'));
  }
  if (pose.by === 'paper') {
    p.at({ x: 172 * k, y: top }, (q) => q.add(PAGE, '-66,1! 34,1! 58,-20! -38,-20!').line('dark', '-34,-14,2.5 44,-14,2.5', '-42,-8,2.5 36,-8,2.5', '-24,-3,2.5 4,-3,2.5'));
    p.at({ x: 268 * k, y: top }, (q) => q.add(IRON, '-7,-26! 7,-26! 7,-20! 17,-12 17,0! -17,0! -17,-12 -7,-20!'));
  }
  if (pose.by === 'typewriter') p.at({ x: 186 * k, y: top, size: Math.max(0.85, k) }, (q) => {
    // The sheet stands up behind the roller; the keys go down in steps to the hands.
    q.add(PAGE, '4,-58! 18,-150! 86,-144! 68,-56!').line(IRON, '28,-134,3 72,-130,3', '26,-120,3 74,-116,3', '24,-106,3 70,-102,3', '22,-92,3 52,-90,3');
    q.add(TIN, '-72,0! -76,-14 -66,-20! -20,-34! -6,-60 8,-66! 62,-66! 74,-54 80,0!').add(IRON, '-74,-7! 81,-7! 82,2! -76,2!', '-22,-36! -8,-60! 34,-60! 34,-42 14,-34!');
    q.line(PAGE, '-66,-25,8 -62,-25,8', '-52,-30,8 -48,-30,8', '-38,-35,8 -34,-35,8').line(IRON, '-4,-68,13 78,-68,13').line(BRASS, '84,-68,16 90,-68,16', '-4,-72,4 -22,-86,4').add(BRASS, '42,-38! 66,-38! 66,-26! 42,-26!');
  });
};

/** From where the desk begins. */
const DESK = 92;
const desk: Draw = (p, b, ground) => {
  const [k, top] = [legsOf(b), elbowOf(b) + 16];
  const to = 420 * k;
  p.add(DEEP, `${DESK + 14},${top + 10}! ${DESK + 32},${top + 10}! ${DESK + 26},${ground}! ${DESK + 16},${ground}!`);
  p.add(WOOD, `${238 * k},${top + 10}! ${to - 12},${top + 10}! ${to - 12},${ground - 12}! ${238 * k},${ground - 12}!`).add(DEEP, `${232 * k},${ground - 14}! ${to - 6},${ground - 14}! ${to - 6},${ground}! ${232 * k},${ground}!`).add(dim(WOOD), `${238 * k},${top + 14}! ${to - 12},${top + 14}! ${to - 12},${top + 22}! ${238 * k},${top + 22}!`, `${to - 22},${top + 14}! ${to - 12},${top + 14}! ${to - 12},${ground - 14}! ${to - 22},${ground - 14}!`);
  p.add(WOOD, `${DESK},${top}! ${to},${top}! ${to + 7},${top + 7} ${to},${top + 15}! ${DESK},${top + 15}! ${DESK - 7},${top + 7}`);
  const deep = (ground - 26 - top - 24) / 3;
  for (const n of [0, 1, 2]) {
    const y = top + 25 + n * deep;
    p.add(PALE, `${250 * k},${y}! ${to - 24},${y}! ${to - 24},${y + deep - 9}! ${250 * k},${y + deep - 9}!`).dots(BRASS, 6, [(250 * k + to - 24) / 2, y + deep / 2 - 5]);
  }
  p.at({ x: 366 * k, y: top }, (q) => q.add(BRASS, '-26,0! -20,-10 -5,-13 -4,-92! 4,-92! 5,-13 20,-10 26,0!').add(GREEN, '-52,-84! -46,-108 -22,-122 0,-124 22,-122 46,-108 52,-84!').line(BRASS, '-50,-85,5 50,-85,5'));
  // The ink has been knocked over.
  p.at({ x: 304 * k, y: top }, (q) => q.add(IRON, '-6,-22! 14,-24! 14,-1! -6,-1! -10,-6 -18,-7! -18,-16! -10,-17', '-54,1! -44,-4 -26,-3 -14,-6! 0,-1! 0,2! -30,2! -31,20 -36,26 -41,20 -42,2!'));
};

const armchair: { behind: Draw; over: Draw } = {
  behind: (p, b, ground) => {
    const top = -b.build.torso;
    const to = 88 * legsOf(b);
    p.line(DEEP, `-84,${ground - 40},16 -92,${ground - 4},9`, `${to - 12},${ground - 40},16 ${to - 6},${ground - 4},9`);
    p.add(HIDE, `-50,${ground - 40}! -96,${ground - 34}! -100,40 -110,-60 -122,${top + 50} -130,${top - 16} -120,${top - 50} -92,${top - 58} -66,${top - 38} -34,${top - 6} -22,${top + 40} -36,${top + 86} -54,${top + 120} -50,30!`).add(dim(HIDE), `-34,${top - 6}! -22,${top + 40} -36,${top + 86} -54,${top + 120} -50,30! -76,30! -74,${top + 110} -58,${top + 60} -52,${top + 20}`);
    p.line(SEAM, `-108,${top - 28},3 -106,${top + 40},4 -92,-40,3`);
  },
  over: (p, b, ground) => {
    const [top, to] = [elbowOf(b) + 16, 88 * legsOf(b)];
    p.add(HIDE, `-96,${top + 34} -84,${top + 8} -40,${top + 6} ${to - 40},${top + 2} ${to - 6},${top - 8} ${to + 14},${top + 6} ${to + 12},${top + 28} ${to},${top + 40}! ${to + 1},120 ${to + 2},${ground - 30}! -96,${ground - 30}! -98,60`).add(dim(HIDE), `-90,${top + 42}! -10,${top + 38} ${to - 36},${top + 32} ${to - 22},${top + 42}! ${to - 22},${top + 58}! ${to - 40},${top + 46} -10,${top + 50} -92,${top + 54}!`, `-97,${ground - 46}! ${to + 1},${ground - 46}! ${to + 2},${ground - 30}! -96,${ground - 30}!`);
    p.line(SEAM, `-78,${top + 32},3 -10,${top + 30},4 ${to - 34},${top + 24},4 ${to - 14},${top + 6},3`, `${to - 22},${top + 40},3 ${to - 20},100,5 ${to - 18},${ground - 38},3`).dots(SEAM, 5, [to - 1, top + 14]);
  },
};
const throne: { behind: Draw; over: Draw } = {
  behind: (p, b, ground) => {
    const top = -b.build.torso - 78 * b.build.head;
    p.add(WOOD, `-126,${ground - 20}! -126,${top}! -112,${top - 6} -90,${top - 40} -66,${top - 62}! -42,${top - 40} -20,${top - 6} -6,${top}! -6,30! -40,${ground - 20}!`);
    p.add(VELVET, `-108,30! -108,${top + 22}! -92,${top + 2} -66,${top - 26}! -40,${top + 2} -24,${top + 22}! -24,30!`).add(dim(VELVET), `-66,${top - 26}! -40,${top + 2} -24,${top + 22}! -24,30! -52,30! -52,${top + 30}!`);
    p.add(BRASS, `-66,${top - 108}! -53,${top - 80} -66,${top - 52}! -79,${top - 80}`).dots(BRASS, 13, [-118, top - 12]);
    p.add(VELVET, `-100,50! ${80 * legsOf(b)},50! ${80 * legsOf(b)},${ground - 30}! -100,${ground - 30}!`);
    p.add(WOOD, `-148,${ground - 23}! ${226 * legsOf(b)},${ground - 23}! ${236 * legsOf(b)},${ground}! -160,${ground}!`).add(dim(WOOD), `-153,${ground - 12}! ${231 * legsOf(b)},${ground - 12}! ${236 * legsOf(b)},${ground}! -160,${ground}!`);
  },
  over: (p, b, ground) => {
    const [top, to] = [elbowOf(b) + 15, 90 * legsOf(b)];
    p.open(WOOD, `-112,${top}! ${to},${top}! ${to + 4},${top + 8} ${to},${top + 16}! ${to - 14},${top + 18}! ${to - 14},26! ${to},30! ${to},${ground - 23}! -112,${ground - 23}!`, `-92,${top + 18}! ${to - 30},${top + 18}! ${to - 30},26! -92,26!`, `-90,${ground - 42}! -90,140 -58,84 -11,60! ${to - 58},84 ${to - 22},140 ${to - 22},${ground - 42}!`);
    p.add(dim(WOOD), `${to - 12},44! ${to},44! ${to},${ground - 24}! ${to - 12},${ground - 24}!`, `${to - 12},${top + 18}! ${to - 5},${top + 18}! ${to - 5},28! ${to - 12},26!`);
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
    p.add(WOOD, `${from - 16},-136! ${from - 21},-152 ${from - 8},-166 ${from + 5},-152 ${from},-136! ${from},${ground}! ${from - 16},${ground}!`, `${to},-42! ${to - 5},-56 ${to + 7},-68 ${to + 19},-56 ${to + 14},-42! ${to + 14},${ground}! ${to},${ground}!`, `${from - 4},54! ${to + 4},54! ${to + 4},78! ${from - 4},78!`).add(dim(WOOD), `${from},68! ${to},68! ${to},78! ${from},78!`, `${from - 6},-132! ${from},-134! ${from},${ground}! ${from - 6},${ground}!`, `${to + 8},-38! ${to + 14},-40! ${to + 14},${ground}! ${to + 8},${ground}!`);
    p.add('light', `${from},${soft}! ${to},${soft}! ${to},57! ${from},57!`);
    if (flat) p.add('light', `${from + 2},36! ${from + 2},6 ${from + 22},-8 ${from + 60},4 ${from + 104},4 ${from + 126},36!`).line('second', `${from + 10},36,3 ${from + 70},33,3 ${from + 124},36,3`);
    else p.add('light', `${from + 2},22! ${from + 4},-40 ${from + 30},-92 ${from + 62},-86 ${from + 96},-10 ${from + 104},22!`).add('light-', `${from + 62},-86! ${from + 96},-10 ${from + 104},22! ${from + 60},22! ${from + 70},-20`, `${from},40! ${to},40! ${to},57! ${from},57!`);
  },
  over: (p, b, _ground, pose) => {
    const [, to] = bedOf(b);
    if (pose.lean! < -80) {
      const up = -b.build.torso + 66;
      p.add('second', `${up + 6},40! ${up - 4},-10 ${up + 6},-60! ${up + 50},-64 -40,-54 40,-48 ${to - 70},-38 ${to - 40},-62 ${to - 14},-66 ${to - 2},-30! ${to + 2},52! 60,58 ${up + 20},54!`);
      p.add('light', `${up + 10},48! ${up - 12},-8 ${up + 2},-62! ${up + 26},-65! ${up + 20},-10 ${up + 36},53!`).add('second-', `${to - 66},-40! ${to - 40},-62 ${to - 14},-66 ${to - 2},-30! ${to + 2},52! ${to - 50},55! ${to - 40},10`).fold('second-', `-10,-46,2 14,0,7 8,54,10`, `${to - 130},-42,2 ${to - 106},4,7 ${to - 114},54,10`);
    } else p.add('second', `-46,24! -30,-26 20,-40 110,-42 ${to - 40},-36 ${to - 14},-52 ${to},-20! ${to + 2},48! 100,54 -44,50!`).add('light', '-50,34! -34,-30 -8,-42! 10,-40! -10,-20 -22,38!').add('second-', `${to - 62},-38! ${to - 40},-36 ${to - 14},-52 ${to},-20! ${to + 2},48! ${to - 46},51! ${to - 36},10`).fold('second-', `40,-34,2 60,0,7 56,50,10`, `120,-38,2 146,0,7 138,52,10`);
  },
};

const QUILT: Paper = '#7f97a6';
const QUILT_DARK: Paper = '#5a7284';
/** The head end is behind them: they sit at the foot of it, with their feet on the floor. */
const bedside: Draw = (p, b, ground) => {
  const k = legsOf(b);
  const [from, to] = [-350 * k, 78 * k];
  p.add(WOOD, `${from - 14},${ground}! ${from - 14},-128! ${from - 20},-144 ${from - 6},-158 ${from + 8},-144 ${from + 2},-128! ${from + 2},${ground}!`, `${to - 18},60! ${to - 2},60! ${to - 4},${ground}! ${to - 14},${ground}!`, `${from},60! ${to},60! ${to},82! ${from},82!`);
  p.add('light', `${from + 2},26! ${to - 6},26! ${to + 2},34 ${to},62! ${from + 2},62!`);
  p.add('light', `${from + 4},28! ${from + 4},-6 ${from + 18},-40 ${from + 58},-46 ${from + 92},-28 ${from + 108},28!`).line('second', `${from + 22},-22,2 ${from + 34},6,4 ${from + 30},24,2`, `${from + 60},-30,2 ${from + 70},-4,4 ${from + 88},20,2`);
  p.add(QUILT, `${from + 92},24! ${from + 120},12 ${from + 200},18 ${to - 20},20! ${to + 6},28 ${to + 4},96! ${(from + to) / 2 + 60},106 ${from + 104},98!`).add('light', `${from + 84},24! ${from + 104},8 ${from + 132},14! ${from + 142},50 ${from + 138},100! ${from + 100},97! ${from + 96},50`).add(dim(QUILT), `${from + 140},84! ${(from + to) / 2 + 60},90 ${to + 4},80! ${to + 4},96! ${(from + to) / 2 + 60},106 ${from + 138},100!`);
  p.fold(QUILT_DARK, `${from + 200},26,2 ${from + 214},62,4 ${from + 206},100,6`, `${from + 290},26,2 ${from + 280},62,4 ${from + 292},102,6`);
};

/** In a park, along the path: they sit at the end of it. */
const bench: Draw = (p, b, ground) => {
  const [k, top] = [legsOf(b), -b.build.torso + 66];
  const [from, to] = [-262 * k, 104 * k];
  for (const x of [from + 34, to - 34]) p.line(IRON, `${x - 14},${top - 14},8 ${x - 10},20,9 ${x - 22},${ground - 40},9 ${x - 34},${ground - 5},10`, `${x - 10},38,9 ${x + 12},60,9 ${x + 14},${ground - 40},9 ${x + 26},${ground - 5},10`, `${x - 20},${ground - 50},6 ${x + 14},${ground - 50},6`);
  for (const [y, h] of [[top - 6, 24], [top + 30, 24], [top + 66, 24]]) p.add(GREEN, `${from},${y}! ${to},${y}! ${to + 3},${y + h / 2} ${to},${y + h}! ${from},${y + h}! ${from - 3},${y + h / 2}`).add(dim(GREEN), `${from - 2},${y + h - 7}! ${to + 2},${y + h - 7}! ${to},${y + h}! ${from},${y + h}!`);
  p.add(GREEN, `${from - 6},22! ${to + 6},22! ${to + 10},29 ${to + 6},36! ${from - 6},36! ${from - 10},29`);
};

const FROTH: Paper = '#fbf6ea';
const SHADE: Paper = '#a9cbd0';
const TUB: Paper = '#4d7d8d';
/** On lion's feet, higher behind the back. */
const bath: { behind: Draw; over: Draw } = {
  behind: (p, b) => p.at({ size: Math.max(0.8, legsOf(b)) }, (q) => {
    q.add('light', '-228,-122! -150,-96 -60,-88 100,-88 330,-96! 300,-40! -190,-40!');
    q.line(BRASS, '330,-60,11 334,-150,11 318,-172,11 294,-168,11 286,-148,11').line(BRASS, '322,-134,7 352,-134,7').dots(BRASS, 8, [354, -134], [320, -134]);
  }),
  over: (p, b) => p.at({ size: Math.max(0.8, legsOf(b)) }, (q) => {
    q.add(BRASS, '-150,52! -112,60! -118,84 -100,100 -104,112! -146,112! -158,100 -148,80', '262,52! 224,60! 230,84 214,100 218,112! 258,112! 270,100 260,80');
    q.add(FROTH, '-92,-70! -96,-92 -80,-108 -58,-102 -40,-120 -14,-116 -2,-98 18,-112 46,-108 58,-94 78,-106 104,-104 118,-90 144,-108 176,-102 190,-88 216,-104 244,-98 262,-70!').dots(FROTH, 9, [20, -138], [208, -128]).dots(FROTH, 6, [40, -154], [-28, -144], [226, -146]);
    q.line(SHADE, '-70,-90,2 -56,-86,3 -44,-94,2', '20,-94,2 36,-90,3 50,-96,2', '148,-92,2 162,-86,3 178,-92,2', '92,-88,2 104,-86,3 112,-88,2');
    q.add(TUB, '-226,-112! -150,-82 -60,-72 100,-72 326,-86! 318,-20 290,32 244,62 180,72! -80,72! -150,58 -200,10 -222,-50').add(dim(TUB), '326,-86! 318,-20 290,32 244,62 180,72! -80,72! -150,58 -186,24! -120,40 -40,46 120,44 200,20 244,-24 258,-80!').line('light', '-232,-120,16 -150,-88,15 -60,-77,15 100,-77,15 332,-92,16').line(SHADE, '-186,-28,3 -160,18,5 -118,44,3');
  }),
};

const BLUE: Paper = '#54808c';
/** They stand before it; one sees what they paint. */
const EASEL = 128;
const easel: { behind: Draw; over: Draw } = {
  behind: (p, b, ground) => {
    const [k, top] = [b.build.high < 0.8 ? 0.8 : 1, -b.build.torso - 120];
    p.at({ x: EASEL * k + 8 }, (q) => {
      q.line(WOOD, `92,${top - 30},10 150,20,11 196,${ground - 4},10`, `92,${top - 30},10 62,20,11 22,${ground - 4},10`).line(DEEP, `92,${top},8 104,20,8 112,${ground - 20},7`, `50,74,7 160,74,7`);
      q.line(WOOD, `92,${top - 40},14 92,${top + 20},14`);
      q.add('light', `18,${top + 6}! 184,${top - 14}! 184,-24! 18,-34!`);
      const low = -34;
      q.at({ y: low }, (r) => {
        const high = -(top + 6 - low);
        r.add('#a9c9cf', `28,${10 - high}! 174,${-8 - high}! 174,-56! 28,-60!`).add('#e2b04a', `112,${34 - high} 130,${50 - high} 112,${66 - high} 94,${50 - high}`);
        r.add(BLUE, `28,${-high * 0.5}! 56,${-high * 0.66} 84,${-high * 0.5} 118,${-high * 0.7} 174,${-high * 0.46}! 174,-50! 28,-50!`).add('#6d8f4e', '28,-72! 70,-86 120,-70 174,-82! 174,-2! 28,-10!');
      });
      q.add(WOOD, '6,-36! 196,-24! 196,-10! 6,-20!');
    });
  },
  over: (p, b) => {
    // The palette, on the hand that doesn't paint.
    p.at({ x: b.far.wrist[0] + 6, y: b.far.wrist[1] + 2, rot: -8 }, (q) => q.add(PALE, '-34,6 -20,-14 14,-22 50,-14 62,2 48,18 22,20 8,14 -10,22').dots('#a8322d', 6.5, [44, -3], [-6, -6]).dots('light', 6.5, [28, -11]).dots(BLUE, 6.5, [11, -12], [38, 10]));
  },
};

/** Between the knees, the neck beside the ear; the bow is in the near hand. */
export const CELLO = { x: 176, rot: -11 };
const cello: Draw = (p, b, ground) => p.at({ x: CELLO.x * legsOf(b), y: ground - 2, rot: CELLO.rot, size: (b.build.torso / 196) * 0.94 }, (q) => {
  q.line(IRON, '0,0,5 0,-50,6');
  q.add('#8c4a22', '0,-40 40,-46 66,-72 70,-108 54,-142 34,-164! 40,-190 58,-206! 58,-236 42,-268 16,-284! -16,-284! -42,-268 -58,-236 -58,-206! -40,-190 -34,-164! -54,-142 -70,-108 -66,-72 -40,-46');
  q.add('#b5672f', '0,-50 36,-56 58,-78 60,-108 46,-136 24,-164! 30,-192 48,-210! 48,-234 34,-260 12,-274! -12,-274! -34,-260 -48,-234 -48,-210! -30,-192 -24,-164! -46,-136 -60,-108 -58,-78 -36,-56');
  q.line('dark', '-26,-190,3 -31,-168,5 -25,-146,3', '26,-190,3 31,-168,5 25,-146,3').add('dark', '-9,-66! 9,-66! 13,-126! -13,-126!', '-11,-206! 11,-206! 8,-430! -8,-430!').add(PALE, '-24,-150! -18,-164! 18,-164! 24,-150! 8,-156 -8,-156');
  q.line(PAGE, '-4,-126,2 -3,-420,2', '4,-126,2 3,-420,2').add('#8c4a22', '-9,-424! 9,-424! 11,-470! 4,-488 14,-498 6,-514 -10,-510 -16,-494 -11,-470!').line('dark', '-24,-440,7 24,-440,7', '-24,-458,7 24,-458,7');
});

const pot: Draw = (p, b) => p.at({ x: b.far.wrist[0] - 4, y: b.far.wrist[1] + 116 }, (q) => {
  q.add('light', '-26,-86! -34,-108 -20,-126 -28,-150! -10,-128 -22,-108 -14,-86!', '30,-86! 22,-106 34,-122 28,-142! 44,-120 32,-104 40,-86!');
  q.add(COPPER, '-56,-64! 56,-64! 54,-18 40,0! -40,0! -54,-18').add(COPPER, '-76,-52! -56,-54! -56,-44! -76,-42!', '56,-54! 76,-52! 76,-42! 56,-44!').add(dim(COPPER), '22,-60! 56,-60! 54,-18 40,0! 4,0! 22,-20').add(STEEL, '-60,-70! 60,-70! 60,-60! -60,-60!');
});
const stove: Draw = (p, b, ground) => {
  const [x, y] = [b.far.wrist[0] - 4, b.far.wrist[1] + 116];
  p.add(IRON, `${x + 70},${y + 4}! ${x + 70},${y - 190}! ${x + 94},${y - 190}! ${x + 94},${y + 4}!`, `${x + 64},${y - 176}! ${x + 100},${y - 176}! ${x + 100},${y - 164}! ${x + 64},${y - 164}!`);
  p.add(IRON, `${x - 88},${y}! ${x + 112},${y}! ${x + 116},${y + 14}! ${x - 92},${y + 14}!`, `${x - 80},${y + 10}! ${x + 104},${y + 10}! ${x + 104},${ground - 34}! ${x - 80},${ground - 34}!`, `${x - 80},${ground - 40}! ${x - 52},${ground - 40}! ${x - 66},${ground - 20} ${x - 72},${ground}! ${x - 92},${ground}! ${x - 82},${ground - 20}`, `${x + 104},${ground - 40}! ${x + 76},${ground - 40}! ${x + 90},${ground - 20} ${x + 96},${ground}! ${x + 116},${ground}! ${x + 106},${ground - 20}`).add(dim(IRON), `${x + 92},${y + 14}! ${x + 104},${y + 14}! ${x + 104},${ground - 36}! ${x + 92},${ground - 36}!`, `${x - 80},${y + 14}! ${x + 104},${y + 14}! ${x + 104},${y + 22}! ${x - 80},${y + 22}!`, `${x + 86},${y - 162}! ${x + 94},${y - 162}! ${x + 94},${y}! ${x + 86},${y}!`);
  p.line(BRASS, `${x - 84},${y + 30},6 ${x + 108},${y + 30},6`);
  p.open(BRASS, `${x - 62},${y + 50}! ${x + 24},${y + 50}! ${x + 24},${ground - 52}! ${x - 62},${ground - 52}!`, `${x - 58},${y + 54}! ${x + 20},${y + 54}! ${x + 20},${ground - 56}! ${x - 58},${ground - 56}!`);
  p.add('#e07a2c', `${x + 44},${y + 58}! ${x + 88},${y + 58}! ${x + 88},${y + 96}! ${x + 44},${y + 96}!`).add(BRASS, `${x + 52},${y + 96}! ${x + 54},${y + 80} ${x + 62},${y + 68}! ${x + 68},${y + 82} ${x + 76},${y + 74}! ${x + 80},${y + 96}!`).line(BRASS, `${x - 36},${y + 72},6 ${x - 2},${y + 72},6`);
};

const piano: Draw = (p, b, ground) => p.at({ x: 118 * legsOf(b), y: elbowOf(b) + 16 }, (q) => {
  const low = ground - (elbowOf(b) + 16);
  // The lid stands open, as one sees it from the hall.
  q.add(DEEP, '64,2! 70,-196! 120,-196 156,-150 206,-128 262,-124 304,-96 312,-60 306,2!', '-6,8! 0,2! 48,2! 50,-14! 292,-14! 314,-4 318,20 306,42! 0,42! -6,34!');
  q.add(DEEP, `18,36! 38,36! 34,${low - 14}! 22,${low - 14}!`, `256,36! 278,36! 272,${low - 14}! 262,${low - 14}!`, `92,36! 100,36! 100,${low - 26}! 92,${low - 26}!`, `112,36! 120,36! 120,${low - 26}! 112,${low - 26}!`).line(DEEP, `74,${low - 20},7 124,${low - 24},9`);
  q.add(lit(DEEP), '76,-4! 82,-182! 118,-182 150,-138 202,-114 260,-111 294,-88 300,-58 295,-4!').add(dim(DEEP), '-2,32! 310,32! 306,42! 0,42!');
  q.add(PAGE, '58,-15! 34,-94! 52,-98! 76,-15!', '-10,0! 46,0! 46,11! -10,11!');
  q.line(BRASS, '196,-14,6 176,-124,5', '60,2,3 300,2,3').dots(BRASS, 8, [28, low - 8], [267, low - 8]);
});

/** By the sea, for whoever has the tail of a fish. */
const rock: Draw = (p, b, ground) => {
  const k = Math.max(0.8, legsOf(b));
  p.add('#5d6a6e', `${-150 * k},${ground}! ${-176 * k},${ground - 40} ${-140 * k},${ground - 84}! ${-112 * k},${ground - 130} ${-96 * k},40! ${-60 * k},18 0,26! ${58 * k},20 ${92 * k},38! ${104 * k},84 ${128 * k},${ground - 62}! ${172 * k},${ground - 40} ${186 * k},${ground}!`)
    .add('#7d8b8d', `${-96 * k},40! ${-60 * k},18 0,26! ${58 * k},20 ${92 * k},38! ${40 * k},52 ${-10 * k},48 ${-46 * k},64!`, `${-140 * k},${ground - 84}! ${-108 * k},${ground - 92} ${-80 * k},${ground - 70}! ${-110 * k},${ground - 60} ${-150 * k},${ground - 52}!`)
    .line('#46525a', `${-40 * k},${ground - 90},2 ${-56 * k},${ground - 60},5 ${-48 * k},${ground - 24},2`).add('#5f8a5a', `${-168 * k},${ground}! ${-160 * k},${ground - 26} ${-146 * k},${ground - 8}! ${-136 * k},${ground - 38} ${-122 * k},${ground - 10}! ${-108 * k},${ground - 24} ${-100 * k},${ground}!`);
};

const THINGS: Record<string, { behind?: Draw; over?: Draw }> = {
  rock: { behind: rock },
  ...STANDS,
  ...HIGH,
  ...RIDES,
  chair: { behind: chair }, table: { behind: chair, over: table }, desk: { behind: chair, over: desk }, armchair, throne, bed, bedside: { behind: bedside }, bench: { behind: bench }, bath,
  piano: { behind: stool, over: piano }, stove: { behind: stove, over: pot }, easel, cello: { over: cello },
};
export function furniture(p: Pen, pose: Pose, b: Body, ground: number, when: 'behind' | 'over'): void {
  // A clerk has a stool of his own.
  for (const name of [pose.by === 'clerk' ? undefined : pose.seat, pose.by]) if (name) THINGS[name]?.[when]?.(p, b, ground, pose);
}
