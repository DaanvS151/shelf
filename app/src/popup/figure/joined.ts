/** People who hold each other or sit side by side: arms go round and over, so all of them are cut as one. */
import type { Told } from './figure';
import type { Pose } from './pose';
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
  const [hand] = turned([{ x: c.near[0], y: c.near[1] }], { ...t, size: size * c.high });
  return { body: all.slice(0, c.arm), arm: all.slice(c.arm), hand };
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

export const JOINED: Record<string, (who: Who, told: Told) => Piece[]> = {
  'embracing couple': (who, told) => {
    const him = placed(who('man', { looks: looksOf(told.looks, false), colour: told.colour, pose: HOLDS_HER }), { x: -58 });
    const her = placed(who('woman', { looks: looksOf(told.looks, true), pose: HOLDS_HIM }), { x: 46, flip: true, size: 0.88 });
    return [...him.body, ...her.body, ...her.arm, ...him.arm];
  },
  'one holding up another': (who, told) => {
    const strong = placed(who('man', { looks: looksOf(told.looks, false), colour: told.colour, pose: SUPPORTS }), { x: 100 });
    const weak = placed(who('man', { looks: ['bandaged head', ...looksOf(told.looks, false)], pose: LEANS }), { x: -112, size: 0.96 });
    return [...strong.body, ...strong.arm, ...weak.body, ...weak.arm];
  },
  'two in a boat': (who, told) => {
    const rower = placed(who('man', { looks: looksOf(told.looks, false), colour: told.colour, pose: ROWS }), { x: -96, y: -52 });
    const other = placed(who('woman', { looks: looksOf(told.looks, true), pose: RIDES }), { x: 190, y: -52, flip: true });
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
    const her = placed(who('woman', { looks: looksOf(told.looks, true), pose: ON_BENCH, build }), { x: 96, flip: true });
    const bench = drawn((p) => {
      p.line(DEEP, '-236,-300,12 -232,-160,12 -240,-6,11', '236,-300,12 232,-160,12 240,-6,11');
      for (const y of [-306, -266, -226]) p.add(WOOD, `-256,${y}! 256,${y}! 256,${y + 26}! -256,${y + 26}!`).add(dim(WOOD), `-256,${y + 18}! 256,${y + 18}! 256,${y + 26}! -256,${y + 26}!`);
      p.add(WOOD, '-262,-166! 262,-166! 262,-144! -262,-144!').line(DEEP, '-250,-150,8 250,-150,8');
    });
    return [...bench, ...him.body, ...her.body, ...him.arm, ...her.arm];
  },
};
