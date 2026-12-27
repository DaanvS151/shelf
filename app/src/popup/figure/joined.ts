/** People who hold each other or sit side by side: arms go round and over, so all of them are cut as one. */
import type { Told } from './figure';
import type { Pose } from './pose';
import { CAGE_DROP, cage, coven, manned } from './aboard';
import { harnessed, HORSES, mare } from './rides';
import { COACH, coach } from './stands';
import { dim, Pen, turned, type Paper, type Piece, type Turn } from './shape';

type Point = [number, number];
/** Somebody before it is paper: x to the right and y down, 0,0 between the feet on the ground. */
export interface Cut {
  /** The paper behind it, if it isn't the cream one. */
  back?: string;
  pieces: Piece[];
  /** Where the arm on our side begins: everything after it. */
  arm: number;
  /** Where the hands are. */
  near: Point;
  far: Point;
  wide: number;
  left: number;
  top: number;
  high: number;
}
type Who = (kind: string, told: Told) => Cut;

const WOOD: Paper = '#7a5233';
const DEEP: Paper = '#54331f';
const PALE: Paper = '#b98a55';
const IRON: Paper = 'dark';

const there = (pieces: Piece[], t: Turn): Piece[] => {
  const at = (ring: Piece['ring']) => turned(ring.map(([x, y]) => ({ x, y })), t).map(({ x, y }) => [x, y] as const);
  return pieces.map((p) => ({ of: p.of, ring: at(p.ring), holes: p.holes?.map(at) }));
};
/** The body and the near arm apart, where they stand. */
const placed = (c: Cut, { size = 1, ...t }: Turn) => {
  const all = there(c.pieces, { ...t, size: size * c.high });
  const [hand, other] = turned([{ x: c.near[0], y: c.near[1] }, { x: c.far[0], y: c.far[1] }], { ...t, size: size * c.high });
  return { body: all.slice(0, c.arm), arm: all.slice(c.arm), hand, other };
};
const drawn = (make: (p: Pen) => void): Piece[] => { const p = new Pen(); make(p); return p.pieces; };
/** From what is said about them, first what only he or only she can have. */
const HERS = /dress|gown|blouse|sari|skirt|tutu|bob|bun|plaits|loose hair|bonnet|headscarf|flowered|ribbon|tiara|shawl/;
const HIS = /moustache|beard|sideburns|bald|braces|suit|tunic|uniform|armour|top hat|bowler|frock/;
const looksOf = (all: string[] = [], her: boolean) => { const [own, others] = her ? [HERS, HIS] : [HIS, HERS]; return [...all.filter((l) => own.test(l)), ...all.filter((l) => !own.test(l) && !others.test(l))]; };

const HOLDS_HER: Pose = { feels: 'asleep', lean: 4, head: 6, near: [0, 0], far: [0, 0], legs: [[-6, -8], [8, 4]], hands: ['flat', 'flat'], touch: [[88, -122], undefined], turn: [86, undefined], one: true, full: true, busy: true };
const HOLDS_HIM: Pose = { feels: 'asleep', lean: 6, head: 10, near: [0, 0], far: [0, 0], legs: [[-5, -8], [3, 0]], hands: ['flat', 'flat'], touch: [[62, -150], undefined], turn: [150, undefined], one: true, full: true, busy: true };
const SUPPORTS: Pose = { lean: 2, head: -4, near: [-76, -50], far: [30, 150], legs: [[-10, -28], [18, 4]], hands: ['flat', 'fist'], full: true, busy: true };
const LEANS: Pose = { feels: 'sad', lean: 24, head: 22, near: [-4, 8], far: [104, 66], legs: [[-4, -52], [40, -20]], hands: ['open', 'open'], full: true, busy: true };
const ROWS: Pose = { lean: -4, head: 4, near: [0, 0], far: [0, 0], legs: [[80, 40], [84, 40]], hands: ['fist', 'fist'], touch: [[72, -84], [90, -64]], seat: 'boat', bare: true, full: true, busy: true };
const RIDES: Pose = { lean: 2, near: [24, 66], far: [40, 84], legs: [[80, 40], [84, 40]], hands: ['flat', 'flat'], seat: 'boat', bare: true, full: true, busy: true };
const ON_BENCH: Pose = { near: [6, 44], far: [16, 40], legs: [[52, -4], [66, 2]], hands: ['flat', 'flat'], seat: 'chair', bare: true, full: true, busy: true };

/** The hand on their side is held out to the child, who walks along in front of them. */
const LEADS: Pose = { lean: 3, head: 10, near: [-24, -4], far: [30, 22], legs: [[-9, -34], [22, 4]], hands: ['open', 'fist'], full: true, busy: true };
const HELD_BY: Pose = { feels: 'glad', lean: 2, head: -10, near: [-86, -136], far: [28, 50], legs: [[-10, -40], [26, 2]], hands: ['fist', 'open'], full: true, busy: true };
/** The elbow out, and a hand laid on that arm. */
const OFFERS: Pose = { feels: 'glad', lean: 1, head: 4, near: [-22, 0], far: [22, 112], legs: [[-9, -34], [22, 4]], hands: ['open', 'fist'], front: true, full: true, busy: true };
const TAKES: Pose = { feels: 'glad', lean: 2, head: 2, near: [0, 0], far: [24, 46], legs: [[-9, -34], [22, 4]], hands: ['flat', 'open'], touch: [[-34, -98], undefined], turn: [64, undefined], raised: [true, false], full: true, busy: true };
const IN_COACH: Pose = { lean: -3, head: 4, near: [16, 78], far: [30, 90], legs: [[86, 2], [88, 10]], hands: ['flat', 'open'], seat: 'carriage', sunk: true, bare: true, full: true, busy: true };
const RIDES_FIRST: Pose = { lean: 5, near: [26, 84], far: [42, 86], legs: [[62, -14], [66, -6]], hands: ['fist', 'fist'], seat: 'horse', bare: true, full: true, busy: true };
const RIDES_ALONG: Pose = { lean: 7, head: 2, near: [0, 0], far: [40, 80], legs: [[58, -10], [62, -4]], hands: ['flat', 'open'], touch: [[138, -84], undefined], turn: [74, undefined], seat: 'horse', bare: true, one: true, full: true, busy: true };

const IN_LIFT: Pose = { lean: -1, head: 2, near: [-10, 8], far: [16, 50], legs: [[-3, -7], [9, 0]], hands: ['open', 'open'], full: true, busy: true };
const STIRS: Pose = { lean: 14, head: 6, near: [66, 84], far: [80, 88], legs: [[-9, -20], [20, 4]], hands: ['fist', 'fist'], full: true, busy: true };
const CALLS: Pose = { feels: 'shouting', lean: 0, head: -8, near: [-126, -158], far: [130, 160], legs: [[-3, -7], [11, 0]], hands: ['open', 'open'], full: true, busy: true };
const THROWS: Pose = { feels: 'glad', lean: 10, head: 8, near: [-30, 36], far: [66, 88], legs: [[-6, -14], [18, 4]], hands: ['fist', 'flat'], full: true, busy: true };
/** The near hand on a pole that lies on that shoulder. */
const BEARS_POLE: Pose = { feels: 'shouting', lean: 7, head: 2, near: [0, 0], far: [36, 92], legs: [[-12, -42], [30, 4]], hands: ['fist', 'open'], touch: [[40, -168], undefined], turn: [128, undefined], full: true, busy: true };
const WITH_SPEAR: Pose = { feels: 'shouting', lean: 5, head: -6, near: [-30, 30], far: [112, 150], legs: [[-14, -44], [34, 6]], hands: ['fist', 'fist'], full: true, busy: true };
/** Holds a blanket by the corner with both hands and leans back. */
const TOSSES: Pose = { feels: 'glad', lean: -13, head: -16, near: [62, 86], far: [70, 94], legs: [[16, 2], [34, 22]], hands: ['fist', 'fist'], full: true, busy: true };
const IS_TOSSED: Pose = { feels: 'shouting', lean: 8, head: -14, near: [-128, -100], far: [140, 112], legs: [[52, -10], [104, 58]], hands: ['open', 'open'], full: true, busy: true };
const IN_BASKET: Pose = { lean: 2, near: [-13, 5], far: [21, 34], legs: [[0, 0], [4, 2]], hands: ['flat', 'open'], sunk: true, full: true, busy: true };

/** A grown-up who holds a child by the hand. What is said about looks is of the grown-up. */
const byTheHand = (big: string, small: string) => (who: Who, told: Told): Piece[] => {
  const grown = placed(who(big, { looks: looksOf(told.looks, big === 'woman'), colour: told.colour, pose: LEADS }), { x: -70 });
  const cut = who(small, { colour: told.second, pose: HELD_BY });
  const first = placed(cut, {});
  // The hand of the child where that of the grown-up is: a tall one bows down to it a little less.
  const child = placed(cut, { x: grown.other.x - first.hand.x + 4 });
  return [...grown.body, ...grown.arm, ...child.body, ...child.arm];
};

export const JOINED: Record<string, (who: Who, told: Told) => Piece[]> = {
  'embracing couple': (who, told) => {
    // In the air their legs trail behind them.
    const trails = told.does === 'flying' || told.does === 'floating';
    const him = placed(who('man', { looks: looksOf(told.looks, false), colour: told.colour, pose: trails ? { ...HOLDS_HER, legs: [[-16, -44], [-2, -22]] } : HOLDS_HER }), { x: -58 });
    const her = placed(who('woman', { looks: looksOf(told.looks, true), colour: told.second, pose: trails ? { ...HOLDS_HIM, legs: [[12, 34], [2, 16]] } : HOLDS_HIM }), { x: 46, flip: true, size: 0.88 });
    return [...him.body, ...her.body, ...her.arm, ...him.arm];
  },
  'one holding up another': (who, told) => {
    const strong = placed(who('man', { looks: looksOf(told.looks, false), colour: told.colour, pose: SUPPORTS }), { x: 100 });
    const weak = placed(who('man', { looks: ['bandaged head', ...looksOf(told.looks, false)], colour: told.second, pose: LEANS }), { x: -112, size: 0.96 });
    return [...strong.body, ...strong.arm, ...weak.body, ...weak.arm];
  },
  'two in a boat': (who, told) => {
    const rower = placed(who('man', { looks: looksOf(told.looks, false), colour: told.colour, pose: ROWS }), { x: -96, y: -52 });
    const other = placed(who('woman', { looks: looksOf(told.looks, true), colour: told.second, pose: RIDES }), { x: 190, y: -52, flip: true });
    const boat = drawn((p) => p.at({ y: -128 }, (q) => {
      q.add(WOOD, '-330,-58! -200,-14 0,2 210,-12 370,-76! 358,-12 320,64 262,116 226,128! -238,128! -280,106 -316,24').add(dim(WOOD), '358,-12! 320,64 262,116 226,128! -238,128! -280,106 -302,66! -170,96 0,102 190,96 300,56');
      q.line(PALE, '-330,-52,11 -200,-8,11 0,8,11 210,-6,11 368,-68,11').line(DEEP, '-314,14,4 -180,46,4 0,56,4 200,48,4 344,0,4');
    }));
    const inside = drawn((p) => p.at({ y: -128 }, (q) => q.add(DEEP, '-326,-56! -190,-30 0,-20 200,-30 366,-74! 340,20! -290,20!')));
    const { x, y } = rower.hand;
    const deg = (Math.atan2(-124 - y, 66 - x) * 180) / Math.PI;
    const oar = drawn((p) => p.at({ x: x + 6, y, rot: deg }, (q) => q.line(PALE, '-34,0,10 40,0,9 220,0,10').add(PALE, '206,-5! 232,-17 304,-18! 308,0 304,18! 232,17 206,5!')).line(IRON, '52,-134,5 54,-118,6 64,-112,6 74,-118,6 76,-136,5'));
    return [...inside, ...other.body, ...rower.body, ...boat, ...oar, ...other.arm, ...rower.arm];
  },
  'two on a bench': (who, told) => {
    const build = { thigh: 0.42 };
    const him = placed(who('man', { looks: looksOf(told.looks, false), colour: told.colour, pose: ON_BENCH, build }), { x: -100 });
    const her = placed(who('woman', { looks: looksOf(told.looks, true), colour: told.second, pose: ON_BENCH, build }), { x: 96, flip: true });
    const bench = drawn((p) => {
      p.line(DEEP, '-236,-300,12 -232,-160,12 -240,-6,11', '236,-300,12 232,-160,12 240,-6,11');
      for (const y of [-306, -266, -226]) p.add(WOOD, `-256,${y}! 256,${y}! 256,${y + 26}! -256,${y + 26}!`).add(dim(WOOD), `-256,${y + 18}! 256,${y + 18}! 256,${y + 26}! -256,${y + 26}!`);
      p.add(WOOD, '-262,-166! 262,-166! 262,-144! -262,-144!').line(DEEP, '-250,-150,8 250,-150,8');
    });
    return [...bench, ...him.body, ...her.body, ...him.arm, ...her.arm];
  },
  'adult and child': (who, told) => byTheHand((told.looks ?? []).some((l) => HERS.test(l)) ? 'woman' : 'man', 'boy')(who, told),
  'man and girl': byTheHand('man', 'girl'),
  'woman and boy': byTheHand('woman', 'boy'),
  'woman and girl': byTheHand('woman', 'girl'),
  'two walking arm in arm': (who, told) => {
    const him = placed(who('man', { looks: looksOf(told.looks, false), colour: told.colour, pose: OFFERS }), { x: -52 });
    const her = placed(who('woman', { looks: looksOf(told.looks, true), colour: told.second, pose: TAKES }), { x: 84 });
    return [...her.body, ...him.body, ...her.arm, ...him.arm];
  },
  'two in a carriage': (who, told) => {
    const him = placed(who('man', { looks: looksOf(told.looks, false), colour: told.colour, pose: IN_COACH }), { x: -88 });
    const her = placed(who('woman', { looks: looksOf(told.looks, true), colour: told.second, pose: IN_COACH }), { x: 118, flip: true });
    const { behind, over } = coach(told.colour && ['red', 'pink', 'brown'].includes(told.colour) ? 'blue' : 'red', 1);
    const at = (draw: typeof over) => drawn((p) => p.at({ y: -COACH }, (q) => draw(q, undefined!, 0, {} as Pose)));
    // The shafts are on both sides of the horse; the one on ours comes with the coach.
    const horse = drawn((p) => { p.at({ x: 524, y: -432 * 0.8, size: 0.8 }, (q) => harnessed(q, (told.looks ?? []).find((l) => HORSES.includes(l)))); p.line(IRON, '304,-256,4 470,-318,4 738,-366,4').line('#c9a24a', '440,-130,8 560,-166,8 640,-176,7'); });
    return [...horse, ...at(behind), ...her.body, ...her.arm, ...him.body, ...him.arm, ...at(over)];
  },
  'two in a lift': (who, told) => {
    const him = placed(who('man', { looks: looksOf(told.looks, false), colour: told.colour, pose: IN_LIFT }), { x: -74, y: -CAGE_DROP });
    const her = placed(who('woman', { looks: looksOf(told.looks, true), colour: told.second, pose: IN_LIFT }), { x: 84, y: -CAGE_DROP, flip: true });
    const { behind, over } = cage(-172, 180);
    const at = (draw: typeof over) => drawn((p) => p.at({ y: -314 }, (q) => draw(q, 314 - CAGE_DROP)));
    return [...at(behind), ...him.body, ...him.arm, ...her.body, ...her.arm, ...at(over)];
  },
  /** Round a cauldron on a fire: one stirs in it, one throws something in and one says the words. */
  'three witches': (who, told) => {
    const looks: string[][] = [['robe', 'loose hair', 'grey hair', 'hooked nose', 'pointed hat'], ['robe', 'long hair', 'red hair', 'hooked nose', 'pointed hat', 'shawl'], ['robe', 'loose hair', 'white hair', 'hooked nose', 'hood']];
    const left = placed(who('witch', { looks: looks[0], colour: told.colour ?? 'purple', pose: STIRS, skin: told.skin }), { x: -272 });
    const back = placed(who('witch', { looks: looks[2], colour: told.second ?? 'grey', pose: CALLS }), { x: -8, y: -84 });
    const right = placed(who('witch', { looks: looks[1], colour: 'green', pose: THROWS }), { x: 272, flip: true });
    const { behind, over } = coven;
    return [...drawn(behind), ...back.body, ...back.arm, ...drawn((p) => over(p, [left.hand.x, left.hand.y])), ...left.body, ...left.arm, ...right.body, ...right.arm];
  },
  /** Four of them, close together in the basket. */
  /** They bring in what they hunted, with paint on their faces: two have the pole on the shoulder, two run along behind it with spears. */
  'boys with a pig on a pole': (who, told) => {
    const boy = (colour: Told['colour'], hair: string[], pose: Pose) => who('boy', { looks: ['bare', 'barefoot', 'painted face', 'thin', ...hair], colour, pose });
    const [first, last] = [placed(boy(told.colour ?? 'brown', ['tousled hair', 'red hair'], BEARS_POLE), { x: 290 }), placed(boy(told.second ?? 'grey', ['tousled hair', 'black hair'], BEARS_POLE), { x: -262, y: 4 })];
    const [one, other] = [placed(boy('blue', ['short hair', 'blond hair'], WITH_SPEAR), { x: -66, y: -46 }), placed(boy('green', ['curls', 'brown hair'], WITH_SPEAR), { x: 114, y: -54 })];
    const spear = ({ x, y }: Turn, rot: number) => drawn((p) => void p.at({ x, y, rot }, (q) => q.line(PALE, '-196,0,8 150,0,7').add('#c4bba8', '142,-13! 214,0! 142,13! 152,0!').line(DEEP, '134,-6,4 140,6,4', '142,-7,4 150,7,4')));
    const [from, to] = [last.hand, first.hand];
    const slope = (Math.atan2(to.y! - from.y!, to.x! - from.x!) * 180) / Math.PI;
    const pig = drawn((p) => void p.at({ x: (from.x! + to.x!) / 2 - 36, y: (from.y! + to.y!) / 2, rot: slope }, (q) => {
      // By its feet, so the back is below and the head hangs over.
      const [HOG, HOG_DARK, HOG_LIGHT]: Paper[] = ['#a87563', '#6b4338', '#c79884'];
      q.line(HOG_DARK, '-84,140,38 -106,70,22 -64,8,16', '56,140,36 86,70,20 52,8,15');
      q.add(HOG_DARK, '-140,186! -132,226! -112,214! -98,240! -78,226! -58,250! -40,234! -18,254! 2,234! 24,250! 44,228! 66,236! 84,204!').line(HOG_DARK, '-138,148,7 -164,158,6 -168,180,6 -150,184,5 -152,168,5');
      q.add(HOG, '-140,150! -128,112 -84,96 -20,98 50,96 96,108! 132,120 170,146 206,160! 214,190! 186,206 150,218 104,212! 60,228 -20,234 -92,220 -134,192');
      q.add(HOG_LIGHT, '-80,106! -20,104 46,104! 14,124 -46,126!').line(HOG_LIGHT, '-66,142,34 -48,70,20 -64,8,15', '72,142,32 40,70,19 52,8,14');
      q.add(HOG_DARK, '104,166! 78,196 74,250! 108,240 138,196!').add('#dca894', '200,154! 216,158 226,176 224,192 210,198! 202,180').line(HOG_DARK, '158,152,3 184,162,3 202,166,3', '211,170,4 212,174,4', '215,184,4 216,188,4').line(IRON, '142,182,3.4 152,188,3.4 164,184,3.4').add('#f1e6c8', '176,158! 184,182! 192,163!');
      q.add(IRON, '-76,-4! -50,-4! -56,14! -70,14!', '42,-4! 66,-4! 60,14! 48,14!');
    }));
    const dx = (to.x! - from.x!) / Math.hypot(to.x! - from.x!, to.y! - from.y!), dy = (to.y! - from.y!) / Math.hypot(to.x! - from.x!, to.y! - from.y!);
    const pole = drawn((p) => {
      p.line(PALE, `${from.x! - dx * 86},${from.y! - dy * 86},13 ${to.x! + dx * 92},${to.y! + dy * 92},12`);
      for (const at of [-70, 46]) { const [x, y] = [(from.x! + to.x!) / 2 - 28 + dx * at, (from.y! + to.y!) / 2 + dy * at]; p.line('#d8bf8a', ...[-9, 0, 9, 18].map((n) => `${x + n - 4},${y - 10},5 ${x + n + 3},${y + 13},5`)); }
    });
    return [...one.body, ...spear(one.other, -58), ...one.arm, ...other.body, ...spear(other.other, -50), ...other.arm, ...pig, ...last.body, ...first.body, ...pole, ...last.arm, ...first.arm];
  },
  /** In the dormitory: four hold the corners, and up goes the fifth. */
  'tossed in a blanket': (who, told) => {
    const boy = (colour: Told['colour'], hair: string[], pose: Pose) => who('boy', { looks: [...(told.looks?.length ? told.looks : ['nightshirt']), ...hair], colour, pose });
    const back = [placed(boy('green', ['curls', 'red hair'], TOSSES), { x: -184, y: -72, size: 0.95 }), placed(boy('purple', ['parted hair', 'blond hair'], TOSSES), { x: 192, y: -72, size: 0.95, flip: true })];
    const front = [placed(boy(told.colour ?? 'blue', ['short hair', 'black hair'], TOSSES), { x: -262 }), placed(boy(told.second ?? 'red', ['tousled hair', 'brown hair'], TOSSES), { x: 270, flip: true })];
    const up = placed(boy('white', ['curls', 'blond hair'], IS_TOSSED), { x: 142, y: -516, rot: -66 });
    const [a, b, c, e] = [back[0].hand, back[1].hand, front[1].hand, front[0].hand].map(({ x, y }) => [x!, y!]);
    const mid = [(e[0] + c[0]) / 2, (e[1] + c[1]) / 2];
    const cloth = drawn((p) => {
      p.add('#7f2f2a', `${a[0] - 8},${a[1]}! ${(a[0] + b[0]) / 2},${a[1] - 4} ${b[0] + 8},${b[1]}! ${c[0] + 10},${c[1]}! ${mid[0]},${mid[1] + 6} ${e[0] - 10},${e[1]}!`);
      p.add('#b5493c', `${a[0]},${a[1] - 6}! ${(a[0] + b[0]) / 2},${a[1] + 16} ${b[0]},${b[1] - 6}! ${c[0] + 6},${c[1] - 4}! ${mid[0]},${mid[1] + 34} ${e[0] - 6},${e[1] - 4}!`);
      const across = (t: number): [number, number, number, number] => [a[0] + (b[0] - a[0]) * t, a[1] + 14 - Math.abs(t - 0.5) * 24, e[0] + (c[0] - e[0]) * t, e[1] + 24 - Math.abs(t - 0.5) * 44];
      p.line('#eadcbc', ...[0.16, 0.38, 0.62, 0.84].map((t) => { const [x, y, u, v] = across(t); return `${x},${y},5 ${u},${v},9`; }));
      p.line('#eadcbc', `${(a[0] + e[0]) / 2 + 6},${(a[1] + e[1]) / 2 - 2},5 ${mid[0]},${(a[1] + mid[1]) / 2 + 24},6 ${(b[0] + c[0]) / 2 - 6},${(b[1] + c[1]) / 2 - 2},5`);
      // The edge hangs down in folds.
      p.add('#8f372f', `${e[0] - 8},${e[1] - 2}! ${mid[0]},${mid[1] + 32} ${c[0] + 8},${c[1] - 2}! ${c[0] - 14},${c[1] + 34}! ${c[0] - 60},${mid[1] + 40} ${mid[0] + 50},${mid[1] + 58} ${mid[0]},${mid[1] + 52} ${mid[0] - 60},${mid[1] + 60} ${e[0] + 60},${mid[1] + 40} ${e[0] + 14},${e[1] + 34}!`);
      p.line('#5f7f9a', '-96,-440,5 -104,-404,8 -98,-368,5', '8,-420,5 4,-388,8 8,-356,5', '112,-436,5 118,-402,8 112,-368,5');
    });
    return [...back.flatMap((x) => [...x.body, ...x.arm]), ...cloth, ...front.flatMap((x) => [...x.body, ...x.arm]), ...up.body, ...up.arm];
  },
  /** Five in a row with a bridge of planks on their shoulders; the first one sees where they are going. */
  'men carrying a bridge': (who, told) => {
    const hair = [['tousled hair', 'black hair'], ['short hair', 'brown hair', 'beard'], ['bald', 'thin'], ['long hair', 'red hair'], ['long hair', 'black hair', 'tall']];
    const skins = ['brown', 'light', 'dark', 'light', 'light'] as const;
    const steps: Pose['legs'][] = [[[-20, -46], [30, 4]], [[24, 2], [-22, -50]], [[-14, -40], [34, 6]], [[28, 4], [-18, -46]], [[-22, -50], [34, 8]]];
    const men = hair.map((h, n) => placed(who('man', { looks: ['rags', 'barefoot', ...h, ...(n === 4 ? (told.looks ?? []) : [])], colour: n === 4 ? (told.colour ?? 'brown') : (['grey', 'brown', 'grey', 'brown'] as const)[n], skin: n === 4 ? (told.skin ?? 'brown') : skins[n], pose: { feels: n === 2 ? 'afraid' : 'stern', lean: 10, head: -4, near: [0, 0], far: [0, 0], legs: steps[n], hands: ['flat', 'flat'], touch: [[34, -214], [70, -208]], turn: [150, 150], full: true, busy: true } }), { x: -392 + n * 196, y: n % 2 ? -20 : 6, size: 0.94 }));
    const bridge = drawn((p) => p.at({ y: -520 }, (q) => {
      q.add(DEEP, '-540,2! 540,2! 540,30! -540,30!').add(WOOD, '-552,-30! 552,-30! 552,8! -552,8!').add(PALE, '-552,-38! 552,-38! 552,-26! -552,-26!');
      q.line(DEEP, ...Array.from({ length: 13 }, (_, n) => `${-498 + n * 83},-26,5 ${-498 + n * 83},6,5`)).line(IRON, '-420,-34,9 -420,28,9', '0,-34,9 0,28,9', '420,-34,9 420,28,9');
      // Arrows that were meant for them.
      for (const [x, r] of [[-300, -22], [-120, 12], [214, -14], [332, 20]]) q.at({ x, y: -34, rot: r }, (a) => a.line('#8a6a44', '0,0,5 0,-84,5').add('#f1e6c8', '-9,-70! 0,-82! 9,-70! 9,-92! 0,-104! -9,-92!'));
    }));
    return [...men.flatMap((m) => m.body), ...bridge, ...men.flatMap((m) => m.arm)];
  },
  'men in a balloon': (who, told) => {
    const men: [Told, Turn][] = [
      [{ looks: ['suit', 'beard', 'grey hair', 'short hair'], colour: told.colour ?? 'brown', pose: { ...IN_BASKET, near: [-20, 20], far: [116, 160], hands: ['flat', 'open'] } }, { x: 62, y: 62 }],
      [{ looks: ['waistcoat', 'short hair', 'black hair', 'cap'], colour: told.second ?? 'teal', pose: { ...IN_BASKET, near: [-24, 16], far: [20, 60] } }, { x: -52, y: 64, flip: true }],
      [{ looks: ['uniform', 'moustache', 'brown hair', 'peaked cap'], colour: 'blue', pose: { ...IN_BASKET, near: [44, 146], far: [0, 0], touch: ['eyes', undefined], head: 6 } }, { x: 134, y: 86 }],
      [{ looks: ['shirt', 'tousled hair', 'blond hair', 'braces'], colour: 'red', pose: { ...IN_BASKET, near: [-128, -166], far: [20, 60] } }, { x: -122, y: 88 }],
    ];
    const all = men.map(([own, t]) => placed(who('man', { skin: told.skin, ...own }), { ...t, size: 0.9 }));
    return [...drawn(manned.behind), ...all.flatMap((m) => [...m.body, ...m.arm]), ...drawn(manned.over)];
  },
  'two on horseback': (who, told) => {
    const { behind, reins } = mare((told.looks ?? []).find((l) => HORSES.includes(l)));
    const first = placed(who('man', { looks: looksOf(told.looks, false), colour: told.colour, pose: RIDES_FIRST }), { x: 10 });
    const second = placed(who('woman', { looks: looksOf(told.looks, true), colour: told.second, pose: RIDES_ALONG }), { x: -124 });
    const at = (draw: (p: Pen) => void) => drawn((p) => p.at({ y: -458 }, draw));
    return [...at(behind), ...second.body, ...first.body, ...second.arm, ...at((q) => reins(q, [first.hand.x + 4, first.hand.y + 458])), ...first.arm];
  },
};
