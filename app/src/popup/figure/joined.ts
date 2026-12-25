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
    const him = placed(who('man', { looks: looksOf(told.looks, false), colour: told.colour, pose: IN_LIFT }), { x: -84, y: -CAGE_DROP });
    const her = placed(who('woman', { looks: looksOf(told.looks, true), colour: told.second, pose: IN_LIFT }), { x: 92, y: -CAGE_DROP, flip: true });
    const { behind, over } = cage(-190, 196);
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
