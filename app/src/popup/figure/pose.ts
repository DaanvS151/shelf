import type { Someone } from '../recipe';
/** How somebody stands, sits or runs. Angles in degrees: 0 hangs straight down, 90 points to the front (the right), 180 straight up. */
export type Bend = [upper: number, lower: number];
export type HandKind = 'open' | 'fist' | 'point' | 'flat' | 'three';
export type Spot = 'mouth' | 'lips' | 'chin' | 'eyes' | 'brow' | 'ear' | 'behind the ear' | 'cheek';
/** What one sees on the face. */
export type Feels = NonNullable<Someone['feels']>;
export type Reach = readonly [x: number, y: number];
export interface Pose {
  /** The back, forwards. */
  lean?: number;
  /** The head on it, forwards. */
  head?: number;
  near: Bend;
  far: Bend;
  /** near and far. */
  legs: [Bend, Bend];
  hands?: [HandKind, HandKind];
  /** The whole body turned: whoever falls. */
  rot?: number;
  /** How far off the ground. */
  up?: number;
  seat?: 'chair' | 'armchair' | 'throne' | 'table' | 'piano' | 'bed' | 'horse' | 'bicycle' | 'boat' | 'sea' | 'wheelchair' | 'car' | 'cart' | 'swing' | 'bedside' | 'bench' | 'bath' | 'desk' | 'rock' | 'branch' | 'wall' | 'couch' | 'carriage';
  /** What they ride if it isn't a horse, or drive if it isn't an open one from the thirties. */
  mount?: 'donkey' | 'modern' | 'today';
  /** The colour of the horse, or of the car. */
  coat?: string;
  /** What stands in front of them, or lies on the table; or what they sit on without a seat. */
  by?: 'stove' | 'plate' | 'paper' | 'typewriter' | 'easel' | 'cello' | 'raft' | 'window' | 'balcony' | 'ladder' | 'perch' | 'booth' | 'balloon' | 'post' | 'crate' | 'clerk' | 'straw' | 'coach box' | 'coach roof' | 'gun' | 'ropes' | 'lift' | 'sleigh' | 'theatre box' | 'tower' | 'ram' | 'fallen cart' | 'platform' | 'haystack' | 'rooftop' | 'barrel' | 'straw bed' | 'waggon' | 'hung tub' | 'lectern';
  /** What they carry with a head on it lies over their shoulder. */
  shoulders?: boolean;
  /** One leg on each side of it: one sees the near one only. */
  astride?: boolean;
  /** All of it the other way round. */
  mirror?: boolean;
  /** Their long hair hangs down in a plait, over the sill. */
  braid?: boolean;
  /** One doesn't see the legs, nor what hangs over them: they are behind a wall or in a basket. */
  sunk?: boolean;
  /** The arms are behind what they look over. */
  tucked?: boolean;
  /** They are cut out with an edge of their own, before what is behind them. */
  halo?: boolean;
  /** Without the furniture: a group has its own. */
  bare?: boolean;
  /** The far arm is behind somebody. */
  one?: boolean;
  /** Seen from above: only so high. */
  flat?: number;
  /** What belongs to it that isn't furniture: an anvil, a tightrope, skates. */
  prop?: string;
  /** On the face; without it they look as they always do. */
  feels?: Feels;
  /** What they have in their hand comes behind them on a rope. */
  tows?: boolean;
  /** Whom they carry or drag: how that body hangs, and where. */
  bears?: { who: string; pose: Pose; x: number; y: number; flip?: boolean; /** Next to what they would be. */ size?: number; /** `hand`: they lie on the ground, pulled along by it; `arm`: they are on their feet behind, held by the wrist. */ by?: 'hand' | 'arm' };
  /** How they have somebody with them when what they hold is a person. */
  lifts?: Pose['bears'];
  /** All of it so much larger than whoever stands next to it: they are seen through a lattice. */
  large?: number;
  /** All of it so much smaller: it is about how high up they are. */
  small?: number;
  /** What they have on their head for it, if nobody says anything else. */
  wears?: string;
  /** Something long is swung over the head, and not put down on the ground. */
  strikes?: boolean;
  /** Where a hand goes, near and far: a spot on the head, or a point seen from the hips. */
  touch?: [Spot | Reach | undefined, Spot | Reach | undefined];
  /** The arms with something in the hands, where they can't go as they usually do with it. */
  holding?: [Bend, Bend];
  /** These elbows go up or back, instead of hanging down. */
  raised?: [boolean, boolean];
  /** The far arm is seen from its end, so it looks shorter. */
  short?: boolean;
  /** Which way a hand points when that isn't on from the arm. */
  turn?: [number | undefined, number | undefined];
  /** The near hand goes behind the back as well. */
  away?: boolean;
  /** Both hands on the ground: so far in front of the shoulders. */
  floor?: [number | undefined, number | undefined];
  /** The far arm comes over the chest. */
  front?: boolean;
  /** In which hand it is, whatever it is. */
  hand?: 'near' | 'far';
  /** What they have in their hand for it if nobody says anything. */
  takes?: string;
  /** The arms do this with something in the hand as well. */
  own?: boolean;
  /** What hangs from the hand does so on the near side, or the legs hide it. */
  low?: boolean;
  /** How the near arm goes with something that hangs from it. */
  carries?: Bend;
  /** No hand left for anything else. */
  full?: boolean;
  /** Both hands on a long tool that works on the ground. */
  works?: boolean;
  /** The arms do something themselves, and what is held doesn't change that. */
  busy?: boolean;
  /** A person may stand like this without anybody asking for it. */
  plain?: boolean;
}
/** The weight is on one leg, the other one stands a little ahead. */
const STAND: [Bend, Bend] = [[-3, -7], [11, 0]];
const WIDE: [Bend, Bend] = [[-13, -18], [19, 7]];
const STRIDE: [Bend, Bend] = [[-9, -36], [24, 4]];
const SEAT: [Bend, Bend] = [[86, 2], [88, 10]];

/** In somebody's arms. */
const LIMP: Pose = { feels: 'asleep', head: -22, near: [0, 0], far: [-160, -150], legs: [[-4, -64], [6, -54]], hands: ['open', 'open'], touch: [[20, -70], undefined], rot: -89, full: true, busy: true };
/** By the feet. */
const HUNG: Pose = { feels: 'afraid', near: [-138, -164], far: [142, 162], legs: [[-3, -2], [3, 2]], hands: ['open', 'open'], rot: 180, full: true, busy: true };
/** By the arms, on their back. */
const DRAGGED: Pose = { feels: 'asleep', lean: 34, head: -18, near: [148, 146], far: [152, 150], legs: [[2, -4], [9, 2]], hands: ['fist', 'fist'], rot: -89, full: true, busy: true };

/** By the wrist, and against it with all their weight. */
const PULLED: Pose = { feels: 'afraid', lean: -20, head: 14, near: [-34, 20], far: [96, 92], legs: [[22, 8], [44, 20]], hands: ['open', 'fist'], full: true, busy: true };

/** With the knees up, in a cart too small for them. */
const IN_CART: Pose = { feels: 'glad', lean: -8, head: 4, near: [40, 84], far: [50, 86], legs: [[128, 34], [120, 42]], hands: ['fist', 'fist'], full: true, busy: true };
/** On somebody's arm, holding on round the neck. */
const CLINGS: Pose = { feels: 'afraid', lean: 16, head: 8, near: [0, 0], far: [118, 150], legs: [[44, -34], [62, -10]], hands: ['flat', 'open'], touch: [[92, -150], undefined], full: true, busy: true };

export const POSES: Record<string, Pose> = {
  standing: { lean: -1, head: 1, near: [-13, 5], far: [21, 34], legs: STAND, plain: true },
  waiting: { lean: -3, head: 5, near: [-36, 44], far: [16, 26], legs: STAND, hands: ['fist', 'open'], plain: true },
  walking: { lean: 4, near: [-28, -10], far: [28, 48], legs: STRIDE, low: true, carries: [24, 36], plain: true },
  running: { lean: 17, head: -10, near: [-64, 24], far: [42, 132], legs: [[-27, -90], [59, 2]], hands: ['fist', 'fist'], up: 12, low: true },
  jumping: { feels: 'glad', lean: 4, head: -10, near: [-118, -150], far: [128, 160], legs: [[-34, -88], [70, -10]], up: 60, own: true },
  dancing: { feels: 'glad', lean: -5, head: 8, near: [-70, -98], far: [108, 168], legs: [[-38, -58], [6, -1]], hands: ['open', 'open'], up: 0, own: true },
  marching: { feels: 'stern', lean: 2, near: [-32, -22], far: [36, 92], legs: [[-13, -34], [54, 6]], hands: ['fist', 'fist'], low: true },
  sneaking: { feels: 'stern', lean: 27, head: -12, near: [16, 102], far: [48, 122], legs: [[-4, -62], [54, -10]], hands: ['open', 'open'], low: true },
  climbing: { feels: 'stern', lean: 9, head: -16, near: [64, 90], far: [142, 172], legs: [[-8, -24], [88, -2]], hands: ['fist', 'fist'], up: 30, own: true },
  falling: { feels: 'amazed', lean: 6, head: -14, near: [-112, -146], far: [118, 152], legs: [[-16, -58], [58, -6]], hands: ['open', 'open'], rot: -118, up: 90 },
  flying: { rot: 72, head: -46, near: [-10, -4], far: [160, 170], legs: [[-8, -10], [2, -4]], up: 150, own: true },
  sitting: { near: [14, 76], far: [26, 60], legs: SEAT, hands: ['flat', 'flat'], seat: 'chair' },
  'sitting on the ground': { lean: -6, head: 6, near: [44, 82], far: [52, 84], legs: [[130, 40], [122, 46]], hands: ['fist', 'fist'], low: true },
  'at a table': { lean: 4, near: [28, 86], far: [44, 88], legs: SEAT, hands: ['flat', 'flat'], seat: 'table' },
  'in bed': { lean: -52, head: 22, near: [0, 0], far: [0, 0], legs: [[84, 88], [84, 88]], hands: ['flat', 'flat'], touch: [[34, -50], [52, -54]], holding: [[54, 116], [72, 112]], seat: 'bed' },
  lying: { feels: 'asleep', head: -8, near: [0, 0], far: [0, 0], legs: [[-2, -2], [3, 2]], hands: ['flat', 'flat'], touch: [[8, -72], [0, -60]], front: true, rot: -89, hand: 'near', busy: true },
  kneeling: { lean: 6, near: [16, 74], far: [30, 78], legs: [[2, -86], [84, 2]], hands: ['open', 'open'] },
  praying: { feels: 'asleep', lean: 4, head: 18, near: [0, 0], far: [0, 0], legs: [[4, -88], [8, -86]], hands: ['flat', 'flat'], touch: [[78, -164], [84, -162]], turn: [160, 160], front: true, short: true, busy: true },
  crouching: { lean: 34, head: -26, near: [40, 74], far: [52, 70], legs: [[98, -34], [108, -24]], hands: ['open', 'flat'], touch: [undefined, [134, -56]], floor: [14, undefined], low: true },
  crawling: { feels: 'sad', lean: 86, head: -56, near: [2, 6], far: [24, 10], legs: [[-26, -90], [28, -88]], hands: ['flat', 'flat'], turn: [80, 80], floor: [4, 44], busy: true },
  bowing: { lean: 46, head: 14, near: [0, 0], far: [-26, -14], legs: STAND, hands: ['flat', 'open'], touch: [[96, -104], undefined], turn: [128, undefined] },
  digging: { feels: 'stern', lean: 32, head: -4, near: [0, 0], far: [0, 0], legs: [[-12, -26], [38, -2]], hands: ['fist', 'fist'], touch: [[46, -96], [92, -6]], takes: 'spade', works: true, busy: true },
  pushing: { feels: 'stern', lean: 31, head: -18, near: [60, 82], far: [70, 86], legs: [[-32, -48], [36, -14]], hands: ['flat', 'flat'], busy: true },
  pointing: { lean: -3, head: 3, near: [-38, 46], far: [86, 91], legs: STAND, hands: ['fist', 'point'], busy: true, hand: 'near' },
  waving: { feels: 'glad', lean: -3, head: 2, near: [-13, 5], far: [110, 150], legs: STAND, hands: ['open', 'open'], own: true, hand: 'near' },
  /** The three middle fingers of one hand together, held up to somebody: a salute. */
  'three fingers up': { lean: -2, head: -5, near: [-13, 5], far: [148, 172], legs: STAND, hands: ['open', 'three'], own: true, hand: 'near' },
  'arms up': { lean: -3, head: -12, near: [-142, -170], far: [146, 170], legs: WIDE, own: true },
  'reaching out': { lean: 10, head: -3, near: [-18, 2], far: [70, 86], legs: STRIDE, hands: ['open', 'flat'], own: true, hand: 'far' },
  'reaching up': { lean: 6, head: -10, near: [-18, 2], far: [112, 124], legs: STRIDE, hands: ['open', 'flat'], own: true, hand: 'far' },
  'reaching high': { lean: 4, head: -14, near: [-18, 2], far: [140, 148], legs: STRIDE, hands: ['open', 'flat'], own: true, hand: 'far' },
  'arms crossed': { feels: 'stern', lean: -4, head: 4, near: [6, 100], far: [18, -76], legs: STAND, hands: ['fist', 'fist'], busy: true, plain: true },
  'hands on hips': { lean: -2, head: 2, near: [-46, 46], far: [48, -42], legs: WIDE, hands: ['fist', 'fist'], plain: true },
  'hands behind the back': { lean: -3, head: 4, near: [-30, 34], far: [4, -52], legs: STAND, hands: ['fist', 'fist'], away: true, plain: true },
  arguing: { feels: 'angry', lean: 9, near: [-40, 44], far: [62, 122], legs: STRIDE, hands: ['fist', 'point'], busy: true, hand: 'near' },
  talking: { lean: 2, head: 1, near: [-14, 36], far: [36, 98], legs: STAND, hands: ['open', 'open'], plain: true },
  thinking: { head: 8, near: [26, 148], far: [20, -74], legs: STAND, hands: ['fist', 'fist'], touch: ['chin', undefined], front: true, busy: true, plain: true },
  crying: { feels: 'crying', lean: 10, head: 28, near: [40, 152], far: [22, -76], legs: STAND, hands: ['flat', 'fist'], touch: ['eyes', undefined], front: true, busy: true },
  frightened: { feels: 'afraid', lean: -14, head: -2, near: [66, 156], far: [86, 156], legs: [[-4, -26], [30, 4]], hands: ['open', 'open'], turn: [166, 172], busy: true },
  'looking out': { feels: 'stern', lean: 5, head: -4, near: [-46, 44], far: [0, 0], legs: STAND, hands: ['fist', 'flat'], touch: [undefined, 'brow'], turn: [undefined, -98], busy: true, hand: 'near' },
  listening: { lean: 12, head: 8, near: [0, 0], far: [18, 20], legs: STRIDE, hands: ['open', 'open'], touch: ['behind the ear', undefined], raised: [true, false], turn: [168, undefined], busy: true },
  fighting: { feels: 'angry', lean: 15, head: -6, near: [36, 146], far: [84, 96], legs: [[-32, -48], [50, -12]], hands: ['fist', 'fist'] },
  throwing: { feels: 'stern', lean: -16, head: 12, near: [-106, -174], far: [78, 98], legs: [[-6, -28], [54, 14]], hands: ['fist', 'open'], hand: 'near', busy: true },
  batting: { feels: 'stern', lean: 8, head: 0, near: [0, 0], far: [0, 0], legs: [[-20, -30], [32, -8]], hands: ['fist', 'fist'], touch: [[-46, -158], [-30, -148]], raised: [true, true], front: true, takes: 'bat', busy: true },
  leading: { lean: 4, head: -6, near: [-60, -48], far: [140, 150], legs: STRIDE, hands: ['open', 'fist'], own: true },
  shouting: { feels: 'shouting', lean: 8, head: -12, near: [0, 0], far: [40, 70], legs: STRIDE, hands: ['open', 'fist'], touch: ['cheek', undefined], turn: [132, undefined], busy: true },
  drinking: { head: -12, near: [0, 0], far: [16, 24], legs: STAND, hands: ['fist', 'open'], touch: ['lips', undefined], hand: 'near', takes: 'cup', busy: true },
  eating: { feels: 'glad', lean: 4, near: [0, 0], far: [44, 90], legs: SEAT, hands: ['fist', 'flat'], touch: ['lips', undefined], seat: 'table', by: 'plate', hand: 'near', takes: 'fork', busy: true },
  writing: { lean: 12, head: 12, near: [34, 86], far: [52, 92], legs: SEAT, hands: ['fist', 'flat'], seat: 'table', by: 'paper', hand: 'near', takes: 'pen', busy: true },
  riding: { lean: 3, near: [24, 82], far: [40, 84], legs: [[62, -14], [66, -6]], hands: ['fist', 'fist'], seat: 'horse' },
  'in an armchair': { lean: -7, head: 6, near: [16, 84], far: [26, 66], legs: SEAT, hands: ['open', 'flat'], seat: 'armchair' },
  'on a throne': { near: [18, 88], far: [-8, 82], legs: SEAT, hands: ['fist', 'fist'], seat: 'throne' },
  sleeping: { feels: 'asleep', lean: -88, head: -14, near: [0, 0], far: [70, 86], legs: [[88, 90], [90, 89]], hands: ['flat', 'flat'], touch: [[-36, -40], undefined], hand: 'near', seat: 'bed', busy: true },
  cooking: { lean: 6, head: 8, near: [-46, 44], far: [48, 92], legs: STAND, hands: ['fist', 'fist'], by: 'stove', takes: 'ladle' },
  'playing the piano': { lean: 6, head: 4, near: [30, 88], far: [48, 90], legs: SEAT, hands: ['flat', 'flat'], turn: [66, 70], seat: 'piano', full: true, busy: true },
  cycling: { feels: 'glad', lean: 20, head: -8, near: [0, 0], far: [0, 0], legs: [[40, 0], [70, 0]], hands: ['fist', 'fist'], touch: [[112, -58], [122, -62]], seat: 'bicycle', full: true, busy: true },
  rowing: { lean: -4, head: 4, near: [0, 0], far: [0, 0], legs: [[80, 40], [84, 40]], hands: ['fist', 'fist'], touch: [[72, -84], [90, -64]], seat: 'boat', full: true, busy: true },
  'in a boat': { lean: 2, near: [24, 66], far: [52, 78], legs: [[80, 40], [84, 40]], seat: 'boat' },
  swimming: { lean: 58, head: -56, near: [66, 88], far: [128, 74], legs: [[-80, -86], [-86, -84]], hands: ['flat', 'flat'], seat: 'sea', full: true, busy: true },
  laughing: { feels: 'laughing', lean: -13, head: -14, near: [0, 0], far: [0, 0], legs: [[-6, -20], [26, 4]], hands: ['open', 'open'], touch: [[44, -78], [66, -104]], turn: [100, 236], holding: [[30, 104], [54, 112]] },
  hammering: { feels: 'stern', lean: 13, head: 6, near: [-134, -186], far: [0, 0], legs: [[-18, -26], [24, -2]], hands: ['fist', 'fist'], touch: [undefined, [108, -8]], turn: [-152, 60], prop: 'anvil', takes: 'hammer', hand: 'near', busy: true },
  hauling: { feels: 'stern', lean: -24, head: 12, near: [0, 0], far: [0, 0], legs: [[6, -34], [40, 26]], hands: ['fist', 'fist'], touch: [[52, -122], [92, -132]], turn: [92, 92], prop: 'taut rope', full: true, busy: true },
  skating: { feels: 'glad', lean: 15, head: -8, near: [-58, -38], far: [66, 84], legs: [[-26, -66], [26, -10]], hands: ['open', 'open'], prop: 'skates', up: 8, low: true },
  clapping: { feels: 'glad', lean: 4, head: -4, near: [0, 0], far: [0, 0], legs: [[-6, -10], [10, 2]], hands: ['flat', 'flat'], touch: [[100, -152], [158, -160]], turn: [138, 222], busy: true },
  'on a tightrope': { feels: 'amazed', near: [0, 0], far: [0, 0], legs: [[-16, -12], [17, 6]], hands: ['fist', 'fist'], touch: [[-70, -74], [104, -74]], prop: 'tightrope', up: 118, full: true, busy: true },
  'upside down': { feels: 'afraid', head: -6, near: [-138, -164], far: [142, 162], legs: [[-3, -2], [3, 2]], hands: ['open', 'open'], prop: 'hung', rot: 180, up: 40, full: true, busy: true },
  hitting: { feels: 'angry', lean: 12, head: 2, near: [-128, -176], far: [70, 100], legs: [[-26, -40], [36, -6]], hands: ['fist', 'fist'], turn: [-150, undefined], hand: 'near', strikes: true, busy: true },
  /** With a stump before them, and an axe over the shoulder. */
  'chopping wood': { feels: 'stern', lean: 10, head: 4, near: [-128, -176], far: [70, 100], legs: [[-18, -26], [24, -2]], hands: ['fist', 'fist'], turn: [-150, undefined], hand: 'near', strikes: true, busy: true, prop: 'stump', takes: 'axe' },
  floating: { lean: 10, head: -8, near: [-40, -22], far: [44, 28], legs: [[-20, -44], [-10, -30]], hands: ['open', 'open'], up: 110, own: true },
  sprawled: { feels: 'asleep', head: -10, near: [-104, -136], far: [116, 146], legs: [[-26, -32], [24, 34]], hands: ['open', 'open'], rot: -88, flat: 0.68, full: true, busy: true },
  'on their stomach': { lean: 74, head: -60, near: [22, 88], far: [38, 90], legs: [[-86, -88], [-92, -90]], hands: ['flat', 'flat'], rot: 0.1, own: true },
  'carrying somebody': { feels: 'sad', lean: -9, head: 10, near: [4, 80], far: [36, 88], legs: STRIDE, hands: ['open', 'open'], bears: { who: 'woman', pose: LIMP, x: 56, y: 40, flip: true }, busy: true, full: true },
  'holding somebody upside down': { feels: 'angry', lean: -8, head: 4, near: [44, 112], far: [100, 128], legs: WIDE, hands: ['flat', 'fist'], bears: { who: 'boy', pose: HUNG, x: 176, y: 196 }, busy: true, full: true },
  dragging: { lean: 26, head: -10, near: [-52, -58], far: [36, 60], legs: [[-26, -38], [36, -2]], hands: ['fist', 'fist'], prop: 'dragged sack', tows: true, busy: true, full: true },
  'dragging somebody': { feels: 'stern', lean: 30, head: -14, near: [-42, -40], far: [30, 56], legs: [[-26, -38], [40, -2]], hands: ['fist', 'fist'], bears: { who: 'man', pose: DRAGGED, x: 0, y: 0, by: 'hand', flip: true }, busy: true, full: true },
  'warming their hands': { feels: 'glad', lean: 12, head: 6, near: [38, 96], far: [58, 98], legs: STAND, hands: ['flat', 'flat'], turn: [116, 118], busy: true, full: true },
  'in a wheelchair': { near: [16, 78], far: [26, 62], legs: SEAT, hands: ['flat', 'flat'], seat: 'wheelchair' },
  driving: { lean: 4, head: -2, near: [0, 0], far: [0, 0], legs: SEAT, hands: ['fist', 'fist'], touch: [[86, -116], [92, -128]], seat: 'car', mount: 'modern', full: true, busy: true },
  'driving an old car': { lean: 4, head: -2, near: [0, 0], far: [0, 0], legs: SEAT, hands: ['fist', 'fist'], touch: [[86, -116], [92, -128]], seat: 'car', full: true, busy: true },
  'driving a cart': { lean: 4, near: [18, 78], far: [36, 82], legs: SEAT, hands: ['fist', 'fist'], seat: 'cart', full: true, busy: true },
  'on a donkey': { lean: 3, near: [24, 78], far: [40, 80], legs: [[60, -10], [64, -4]], hands: ['fist', 'fist'], seat: 'horse', mount: 'donkey' },
  'on a raft': { lean: -6, head: 6, near: [44, 82], far: [52, 84], legs: [[130, 40], [122, 46]], hands: ['fist', 'fist'], low: true, by: 'raft' },
  'on a swing': { feels: 'glad', lean: -14, head: 12, near: [0, 0], far: [0, 0], legs: [[92, 44], [97, 56]], hands: ['fist', 'fist'], touch: [[-28, -146], [-12, -156]], seat: 'swing', full: true, busy: true },
  'sitting on a bed': { lean: 5, head: 5, near: [14, 78], far: [28, 62], legs: SEAT, hands: ['flat', 'flat'], seat: 'bedside' },
  'on a bench': { near: [14, 76], far: [26, 60], legs: SEAT, hands: ['flat', 'flat'], seat: 'bench' },
  'in the bath': { feels: 'glad', lean: -36, head: 24, near: [62, 97], far: [70, 84], legs: [[90, 80], [142, 40]], hands: ['flat', 'open'], holding: [[48, 104], [62, 104]], seat: 'bath' },
  'slumped at a desk': { feels: 'asleep', lean: 60, head: 42, near: [8, 0], far: [0, 0], legs: SEAT, hands: ['open', 'flat'], touch: [undefined, [268, -78]], seat: 'desk', full: true, busy: true },
  typing: { lean: 10, head: 8, near: [0, 0], far: [0, 0], legs: SEAT, hands: ['flat', 'flat'], touch: [[116, -98], [132, -106]], turn: [70, 72], seat: 'table', by: 'typewriter', full: true, busy: true },
  'painting at an easel': { lean: 2, near: [0, 0], far: [24, 86], legs: STAND, hands: ['fist', 'fist'], touch: [[92, -196], undefined], by: 'easel', hand: 'near', takes: 'paintbrush', busy: true },
  'playing the cello': { feels: 'asleep', lean: 3, head: 4, near: [0, 0], far: [0, 0], legs: [[80, -4], [92, 14]], hands: ['fist', 'fist'], touch: [[58, -34], [110, -168]], seat: 'chair', by: 'cello', hand: 'near', takes: 'cello bow', busy: true },
  'in a bath': { feels: 'glad', lean: -36, head: 24, near: [62, 97], far: [70, 84], legs: [[90, 80], [142, 40]], hands: ['flat', 'open'], holding: [[48, 104], [62, 104]], seat: 'bath' },
  // High up, or in something.
  'at a window': { lean: 13, head: -4, near: [0, 0], far: [0, 0], legs: [[0, 0], [4, 2]], hands: ['flat', 'flat'], touch: [[34, -70], [112, -70]], turn: [78, 84], front: true, holding: [[16, 96], [44, 98]], by: 'window', sunk: true, halo: true },
  'on a balcony': { lean: 5, head: -2, near: [0, 0], far: [70, 116], legs: STAND, hands: ['fist', 'open'], touch: [[34, -46], undefined], holding: [[20, 88], [52, 108]], by: 'balcony', halo: true },
  'on a ladder': { lean: 8, head: -10, near: [0, 0], far: [116, 152], legs: [[0, 0], [30, -10]], hands: ['fist', 'open'], touch: [[84, -16], undefined], own: true, hand: 'far', by: 'ladder' },
  'in a tree': { lean: -2, head: 4, near: [0, 0], far: [30, 66], legs: [[74, -12], [84, 14]], hands: ['fist', 'flat'], touch: [[-66, 22], undefined], holding: [[20, 84], [38, 92]], seat: 'branch', halo: true },
  'sitting on a wall': { lean: -3, head: 4, near: [0, 0], far: [0, 0], legs: [[68, -10], [80, 12]], hands: ['flat', 'flat'], touch: [[-70, 14], [70, 4]], turn: [-20, 60], holding: [[20, 84], [38, 92]], seat: 'wall' },
  'standing on a chair': { lean: -3, head: -4, near: [-46, 46], far: [112, 156], legs: STAND, hands: ['fist', 'open'], own: true, hand: 'far', by: 'perch' },
  'on a couch': { lean: -38, head: 26, near: [0, 0], far: [0, 0], legs: [[80, 88], [88, 90]], hands: ['flat', 'flat'], touch: [[22, -44], [84, -40]], turn: [80, 84], holding: [[34, 116], [52, 118]], seat: 'couch' },
  'in a telephone box': { lean: 2, head: 4, near: [-13, 5], far: [6, 14], legs: STAND, hands: ['open', 'open'], takes: 'telephone', by: 'booth', halo: true },
  'in a balloon': { feels: 'glad', lean: 4, head: -4, near: [0, 0], far: [0, 0], legs: [[0, 0], [4, 2]], hands: ['fist', 'fist'], touch: [[-8, -34], [98, -150]], turn: [40, 150], holding: [[20, 92], [48, 108]], by: 'balloon', up: 34, sunk: true, halo: true },
  'in a carriage': { lean: -4, head: 4, near: [18, 82], far: [30, 78], legs: SEAT, hands: ['flat', 'flat'], seat: 'carriage', sunk: true },
  'at a desk': { lean: 13, head: 14, near: [0, 0], far: [0, 0], legs: [[80, -14], [88, 2]], hands: ['fist', 'flat'], touch: [[128, -112], [196, -112]], turn: [undefined, 78], seat: 'chair', by: 'clerk', hand: 'near', takes: 'pen', busy: true },
  'on a pile of straw': { lean: -8, head: 8, near: [44, 82], far: [52, 84], legs: [[130, 40], [122, 46]], hands: ['fist', 'fist'], low: true, by: 'straw' },
  'on a rock': { lean: 3, head: 2, near: [22, 84], far: [34, 72], legs: [[82, 4], [88, 16]], hands: ['flat', 'flat'], seat: 'rock' },
  hiding: { feels: 'afraid', lean: 20, head: -12, near: [-10, 40], far: [-8, -20], legs: [[60, -60], [60, -60]], full: true, busy: true, by: 'crate', sunk: true, tucked: true },
  // Up on something, under it or inside it (aboard.ts).
  'driving a coach': { feels: 'stern', lean: 5, near: [20, 80], far: [38, 84], legs: [[98, 6], [103, 16]], hands: ['fist', 'fist'], by: 'coach box', full: true, busy: true },
  'on the roof of a coach': { feels: 'glad', lean: -5, head: 4, near: [44, 82], far: [52, 84], legs: [[130, 40], [122, 46]], hands: ['fist', 'fist'], low: true, by: 'coach roof' },
  'riding on a gun': { feels: 'glad', lean: -4, head: -4, near: [0, 0], far: [116, 158], legs: [[58, -16], [62, -8]], hands: ['flat', 'open'], touch: [[52, 6], undefined], own: true, hand: 'far', by: 'gun', astride: true },
  'swinging from ropes': { feels: 'glad', lean: -16, head: 14, near: [0, 0], far: [0, 0], legs: [[92, 58], [97, 70]], hands: ['fist', 'fist'], touch: [[-32, -148], [-14, -158]], by: 'ropes', full: true, busy: true },
  'in a lift': { lean: -2, head: 2, near: [-13, 5], far: [21, 34], legs: STAND, by: 'lift', large: 1.22 },
  'in a sleigh': { lean: -8, head: 6, near: [22, 76], far: [36, 80], legs: SEAT, hands: ['fist', 'fist'], by: 'sleigh', sunk: true },
  'in a theatre box': { lean: 7, head: 0, near: [0, 0], far: [0, 0], legs: [[0, 0], [4, 2]], hands: ['flat', 'flat'], touch: [[34, -72], [112, -72]], turn: [78, 84], front: true, holding: [[16, 96], [44, 98]], by: 'theatre box', sunk: true, halo: true },
  'at the top of a tower': { lean: 15, head: 0, near: [0, 0], far: [0, 0], legs: [[0, 0], [4, 2]], hands: ['flat', 'flat'], touch: [[34, -70], [112, -70]], turn: [78, 84], front: true, holding: [[16, 96], [44, 98]], by: 'tower', sunk: true, halo: true },
  'clinging under a sheep': { feels: 'afraid', lean: -84, head: 20, near: [0, 0], far: [0, 0], legs: [[128, 66], [134, 74]], hands: ['fist', 'fist'], touch: [[-104, -92], [-50, -98]], raised: [true, true], turn: [170, 170], full: true, busy: true, by: 'ram', mirror: true },
  'lifting a cart': { feels: 'angry', lean: 76, head: -48, near: [2, 6], far: [24, 10], legs: [[-26, -106], [28, -105]], hands: ['flat', 'flat'], turn: [80, 80], floor: [4, 44], full: true, busy: true, by: 'fallen cart' },
  'standing on a platform': { lean: -1, head: 1, near: [-14, 26], far: [44, 96], legs: STAND, hands: ['open', 'open'], by: 'platform' },
  'sitting on a haystack': { feels: 'glad', lean: -5, head: 4, near: [0, 0], far: [30, 66], legs: [[74, 16], [86, 30]], hands: ['flat', 'flat'], touch: [[-66, 18], undefined], turn: [-20, undefined], holding: [[20, 84], [38, 92]], by: 'haystack' },
  'reading a phone': { lean: 3, head: 20, near: [16, 112], far: [-14, 40], legs: STAND, hands: ['fist', 'open'], takes: 'lit phone', hand: 'near', busy: true },
  'on a rooftop': { feels: 'stern', lean: 15, head: 6, near: [-120, -176], far: [0, 0], legs: [[52, -26], [54, -20]], hands: ['fist', 'fist'], touch: [undefined, [112, -4]], turn: [-146, 60], takes: 'hammer', hand: 'near', busy: true, by: 'rooftop', astride: true },
  'in a barrel': { lean: 3, head: 0, near: [0, 0], far: [0, 0], legs: [[0, 0], [4, 2]], hands: ['flat', 'flat'], touch: [[24, -40], [118, -42]], turn: [70, 84], front: true, holding: [[16, 96], [44, 98]], by: 'barrel', sunk: true },
  'lying on straw asleep': { feels: 'asleep', head: -8, near: [0, 0], far: [0, 0], legs: [[-2, -4], [8, 14]], hands: ['flat', 'flat'], touch: [[8, -72], [0, -60]], front: true, rot: -89, hand: 'near', busy: true, by: 'straw bed' },
  // Hurt, caught, or struck down.
  collapsing: { feels: 'crying', lean: -13, head: -36, near: [-44, -20], far: [58, 30], legs: [[32, -88], [42, -86]], hands: ['open', 'open'], full: true, busy: true },
  'lying hurt': { feels: 'sad', lean: -56, head: 30, near: [0, 0], far: [0, 0], legs: [[126, 40], [88, 88]], hands: ['flat', 'flat'], touch: [[-4, -58], undefined], turn: [96, undefined], floor: [undefined, -58], full: true, busy: true, prop: 'wound' },
  stumbling: { feels: 'amazed', lean: 40, head: -30, near: [14, 72], far: [112, 100], legs: [[-40, -84], [30, -38]], hands: ['open', 'open'], up: 6, full: true, busy: true, prop: 'stone in the way' },
  'tied to a post': { feels: 'sad', lean: 3, head: 20, near: [-28, 34], far: [4, -52], legs: [[-2, -3], [5, 2]], hands: ['fist', 'fist'], away: true, full: true, busy: true, by: 'post' },
  'led away': { feels: 'sad', lean: 9, head: 24, near: [0, 0], far: [0, 0], legs: [[-9, -30], [18, 2]], hands: ['fist', 'fist'], touch: [[74, -44], [92, -48]], turn: [70, 76], full: true, busy: true, prop: 'bound hands' },
  'dragging somebody away': { feels: 'stern', lean: 24, head: -10, near: [-66, -84], far: [30, 56], legs: [[-24, -36], [38, -2]], hands: ['fist', 'fist'], bears: { who: 'man', pose: PULLED, x: 0, y: 0, by: 'arm' }, busy: true, full: true },
  // What only one story needs (tales.ts).
  'pulling a cart': { lean: 16, head: -8, near: [0, 0], far: [34, 66], legs: [[-20, -46], [30, 4]], hands: ['fist', 'open'], touch: [[50, -150], undefined], turn: [150, undefined], prop: 'little cart', bears: { who: 'girl', pose: IN_CART, x: -318, y: 216, size: 0.86 }, full: true, busy: true },
  'on a loaded waggon': { lean: -3, head: 4, near: [0, 0], far: [26, 72], legs: [[84, 4], [90, 24]], hands: ['flat', 'flat'], touch: [[-64, 6], undefined], turn: [-20, undefined], holding: [[20, 84], [38, 92]], by: 'waggon' },
  'driving a modern car': { lean: 2, head: 0, near: [0, 0], far: [0, 0], legs: SEAT, hands: ['fist', 'fist'], touch: [[98, -122], [108, -134]], seat: 'car', mount: 'today', full: true, busy: true },
  'carrying a horn': { feels: 'stern', lean: 2, head: 2, near: [-20, 74], far: [28, 48], legs: STRIDE, hands: ['flat', 'open'], turn: [82, undefined], prop: 'horn', full: true, busy: true },
  'tightrope high up': { feels: 'glad', lean: -2, near: [0, 0], far: [0, 0], legs: [[-18, -12], [26, 2]], hands: ['fist', 'fist'], touch: [[-104, -92], [112, -92]], prop: 'high rope', up: 618, small: 0.56, full: true, busy: true },
  'jumping over ice': { feels: 'afraid', lean: 15, head: -10, near: [-84, -40], far: [92, 118], legs: [[-52, -74], [72, 8]], hands: ['open', 'open'], prop: 'floes', up: 96, lifts: { who: 'boy', pose: CLINGS, x: 96, y: 92, size: 0.72 } },
  'crying at a window': { feels: 'crying', lean: 14, head: 22, near: [0, 0], far: [0, 0], legs: [[0, 0], [4, 2]], hands: ['flat', 'flat'], touch: ['eyes', [112, -70]], turn: [undefined, 84], front: true, full: true, busy: true, by: 'window', sunk: true, halo: true },
  'sleeping in a tub': { feels: 'asleep', lean: -52, head: 6, near: [30, 84], far: [44, 88], legs: [[88, 90], [92, 88]], hands: ['flat', 'flat'], by: 'hung tub', wears: 'nightcap', sunk: true, tucked: true, full: true, busy: true },
  /** Upside down over everybody's head, for whoever can (compose.ts turns them round). */
  'walking on the ceiling': { lean: 4, near: [-28, -10], far: [28, 48], legs: STRIDE, low: true, carries: [24, 36], plain: true },
  'at a lectern': { feels: 'sad', lean: 46, head: 44, near: [0, 0], far: [0, 0], legs: [[-10, -14], [12, 4]], hands: ['flat', 'flat'], touch: [[252, -58], [286, -96]], turn: [84, 100], by: 'lectern', full: true, busy: true },
  studying: { lean: 6, head: 22, near: [18, 104], far: [-14, 116], legs: STAND, hands: ['fist', 'fist'], holding: [[18, 104], [-14, 116]], takes: 'letter', own: true, hand: 'near' },
};
