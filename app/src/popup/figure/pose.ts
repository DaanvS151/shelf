/** How somebody stands, sits or runs. Angles in degrees: 0 hangs straight down, 90 points to the front (the right), 180 straight up. */
export type Bend = [upper: number, lower: number];
export type HandKind = 'open' | 'fist' | 'point' | 'flat';
export type Spot = 'mouth' | 'lips' | 'chin' | 'eyes' | 'brow' | 'ear' | 'cheek';
/** What one sees on the face. */
export type Feels = 'glad' | 'sad' | 'afraid' | 'angry' | 'asleep' | 'stern' | 'amazed' | 'laughing' | 'shouting' | 'crying';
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
  seat?: 'chair' | 'armchair' | 'throne' | 'table' | 'piano' | 'bed' | 'horse' | 'bicycle' | 'boat' | 'sea' | 'wheelchair' | 'car' | 'cart' | 'swing' | 'bedside' | 'bench' | 'bath' | 'desk' | 'rock';
  /** What they ride if it isn't a horse, or drive if it isn't an open one from the thirties. */
  mount?: 'donkey' | 'modern';
  /** The colour of the horse, or of the car. */
  coat?: string;
  /** What stands in front of them, or lies on the table; or what they sit on without a seat. */
  by?: 'stove' | 'plate' | 'paper' | 'typewriter' | 'easel' | 'cello' | 'raft';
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
  bears?: { who: string; pose: Pose; x: number; y: number; flip?: boolean; /** They lie on the ground, pulled along by the hand. */ by?: 'hand' };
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
  /** No hand left for anything else. */
  full?: boolean;
  /** Both hands on a long tool that works on the ground. */
  works?: boolean;
  /** The arms do something themselves, and what is held doesn't change that. */
  busy?: boolean;
  /** A person may stand like this without anybody asking for it. */
  plain?: boolean;
}
const STAND: [Bend, Bend] = [[-3, -5], [5, 2]];
const WIDE: [Bend, Bend] = [[-14, -16], [16, 10]];
const STRIDE: [Bend, Bend] = [[-10, -32], [17, 3]];
const SEAT: [Bend, Bend] = [[86, 2], [88, 10]];

/** In somebody's arms. */
const LIMP: Pose = { feels: 'asleep', head: -22, near: [0, 0], far: [-160, -150], legs: [[-4, -64], [6, -54]], hands: ['open', 'open'], touch: [[20, -70], undefined], rot: -89, full: true, busy: true };
/** By the feet. */
const HUNG: Pose = { feels: 'afraid', near: [-138, -164], far: [142, 162], legs: [[-3, -2], [3, 2]], hands: ['open', 'open'], rot: 180, full: true, busy: true };
/** By the arms, on their back. */
const DRAGGED: Pose = { feels: 'asleep', lean: 34, head: -18, near: [148, 146], far: [152, 150], legs: [[2, -4], [9, 2]], hands: ['fist', 'fist'], rot: -89, full: true, busy: true };

export const POSES: Record<string, Pose> = {
  standing: { near: [-15, 2], far: [16, 22], legs: STAND, plain: true },
  waiting: { near: [-34, 38], far: [18, 12], legs: STAND, hands: ['fist', 'open'], plain: true },
  walking: { lean: 3, near: [-24, -14], far: [25, 40], legs: STRIDE, plain: true },
  running: { lean: 14, head: -6, near: [-58, 22], far: [44, 128], legs: [[-22, -88], [58, 6]], hands: ['fist', 'fist'], up: 10, low: true },
  jumping: { feels: 'glad', lean: 6, head: -8, near: [-120, -150], far: [130, 160], legs: [[-30, -80], [62, 0]], up: 60, own: true },
  dancing: { feels: 'glad', lean: -3, head: 6, near: [-72, -96], far: [112, 172], legs: [[-34, -52], [5, 1]], hands: ['open', 'open'], up: 0, own: true },
  marching: { feels: 'stern', near: [-30, -24], far: [35, 88], legs: [[-12, -30], [52, 10]], hands: ['fist', 'fist'], low: true },
  sneaking: { feels: 'stern', lean: 24, head: -8, near: [18, 100], far: [50, 118], legs: [[-6, -58], [48, -6]], hands: ['open', 'open'], low: true },
  climbing: { feels: 'stern', lean: 8, head: -14, near: [198, 186], far: [118, 164], legs: [[-6, -20], [84, 4]], hands: ['fist', 'fist'], up: 30, own: true },
  falling: { feels: 'amazed', lean: 6, head: -14, near: [-112, -146], far: [118, 152], legs: [[-16, -58], [58, -6]], hands: ['open', 'open'], rot: -118, up: 90 },
  flying: { rot: 72, head: -46, near: [-10, -4], far: [160, 170], legs: [[-8, -10], [2, -4]], up: 150, own: true },
  sitting: { near: [14, 76], far: [26, 60], legs: SEAT, hands: ['flat', 'flat'], seat: 'chair' },
  'sitting on the ground': { lean: -6, head: 6, near: [44, 82], far: [52, 84], legs: [[122, 24], [112, 30]], hands: ['fist', 'fist'], low: true },
  'at a table': { lean: 4, near: [28, 86], far: [44, 88], legs: SEAT, hands: ['flat', 'flat'], seat: 'table' },
  'in bed': { lean: -52, head: 22, near: [0, 0], far: [0, 0], legs: [[84, 88], [84, 88]], hands: ['flat', 'flat'], touch: [[34, -50], [52, -54]], holding: [[54, 116], [72, 112]], seat: 'bed' },
  lying: { feels: 'asleep', head: -8, near: [0, 0], far: [0, 0], legs: [[-2, -2], [3, 2]], hands: ['flat', 'flat'], touch: [[8, -72], [0, -60]], front: true, rot: -89, hand: 'near', busy: true },
  kneeling: { lean: 6, near: [16, 74], far: [30, 78], legs: [[2, -86], [84, 2]], hands: ['open', 'open'] },
  praying: { feels: 'asleep', lean: 4, head: 18, near: [0, 0], far: [0, 0], legs: [[4, -88], [8, -86]], hands: ['flat', 'flat'], touch: [[78, -164], [84, -162]], turn: [160, 160], front: true, short: true, busy: true },
  crouching: { lean: 34, head: -26, near: [40, 74], far: [52, 70], legs: [[98, -34], [108, -24]], hands: ['open', 'flat'], touch: [undefined, [134, -56]], floor: [14, undefined], low: true },
  crawling: { feels: 'sad', lean: 86, head: -56, near: [2, 6], far: [24, 10], legs: [[-26, -90], [28, -88]], hands: ['flat', 'flat'], turn: [80, 80], floor: [4, 44], busy: true },
  bowing: { lean: 46, head: 14, near: [0, 0], far: [-26, -14], legs: STAND, hands: ['flat', 'open'], touch: [[96, -104], undefined], turn: [128, undefined] },
  digging: { feels: 'stern', lean: 32, head: -4, near: [0, 0], far: [0, 0], legs: [[-12, -26], [38, -2]], hands: ['fist', 'fist'], touch: [[46, -96], [92, -6]], takes: 'spade', works: true, busy: true },
  pushing: { feels: 'stern', lean: 26, head: -14, near: [62, 82], far: [70, 86], legs: [[-26, -44], [32, -10]], hands: ['flat', 'flat'], busy: true },
  pointing: { near: [-34, 38], far: [84, 88], legs: STAND, hands: ['fist', 'point'], busy: true, hand: 'near' },
  waving: { feels: 'glad', near: [-14, 2], far: [130, 172], legs: STAND, hands: ['open', 'open'], own: true, hand: 'near' },
  'arms up': { feels: 'glad', head: -12, near: [-140, -168], far: [146, 166], legs: WIDE, own: true },
  'reaching out': { lean: 8, near: [-12, 6], far: [74, 84], legs: STRIDE, hands: ['open', 'flat'], own: true },
  'arms crossed': { feels: 'stern', near: [6, 98], far: [18, -74], legs: STAND, hands: ['fist', 'fist'], busy: true, plain: true },
  'hands on hips': { near: [-46, 44], far: [48, -42], legs: WIDE, hands: ['fist', 'fist'], plain: true },
  'hands behind the back': { near: [-28, 26], far: [-10, -30], legs: STAND, hands: ['fist', 'fist'], plain: true },
  arguing: { feels: 'angry', lean: 9, near: [-40, 44], far: [62, 122], legs: STRIDE, hands: ['fist', 'point'], busy: true, hand: 'near' },
  talking: { near: [-10, 40], far: [38, 92], legs: STAND, hands: ['open', 'open'], plain: true },
  thinking: { head: 8, near: [26, 148], far: [20, -74], legs: STAND, hands: ['fist', 'fist'], touch: ['chin', undefined], front: true, busy: true, plain: true },
  crying: { feels: 'crying', lean: 10, head: 28, near: [40, 152], far: [22, -76], legs: STAND, hands: ['flat', 'fist'], touch: ['eyes', undefined], front: true, busy: true },
  frightened: { feels: 'afraid', lean: -14, head: -2, near: [66, 156], far: [86, 156], legs: [[-4, -26], [30, 4]], hands: ['open', 'open'], turn: [166, 172], busy: true },
  'looking out': { feels: 'stern', lean: 5, head: -4, near: [-46, 44], far: [0, 0], legs: STAND, hands: ['fist', 'flat'], touch: [undefined, 'brow'], turn: [undefined, -98], busy: true, hand: 'near' },
  listening: { lean: 12, head: 8, near: [0, 0], far: [18, 20], legs: STRIDE, hands: ['open', 'open'], touch: ['ear', undefined], raised: [true, false], turn: [150, undefined], busy: true },
  fighting: { feels: 'angry', lean: 14, near: [40, 142], far: [88, 94], legs: [[-32, -46], [44, -8]], hands: ['fist', 'fist'] },
  throwing: { feels: 'stern', lean: -14, head: 8, near: [-104, -176], far: [80, 96], legs: [[-8, -22], [48, 12]], hands: ['fist', 'open'], hand: 'near', busy: true },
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
  hitting: { feels: 'angry', lean: 12, head: 2, near: [-128, -176], far: [70, 100], legs: [[-26, -40], [36, -6]], hands: ['fist', 'fist'], turn: [-150, undefined], takes: 'club', hand: 'near', strikes: true, busy: true },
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
  'on a raft': { lean: -6, head: 6, near: [44, 82], far: [52, 84], legs: [[122, 24], [112, 30]], hands: ['fist', 'fist'], low: true, by: 'raft' },
  'on a swing': { feels: 'glad', lean: -14, head: 12, near: [0, 0], far: [0, 0], legs: [[92, 44], [97, 56]], hands: ['fist', 'fist'], touch: [[-28, -146], [-12, -156]], seat: 'swing', full: true, busy: true },
  'sitting on a bed': { lean: 5, head: 5, near: [14, 78], far: [28, 62], legs: SEAT, hands: ['flat', 'flat'], seat: 'bedside' },
  'on a bench': { near: [14, 76], far: [26, 60], legs: SEAT, hands: ['flat', 'flat'], seat: 'bench' },
  'in the bath': { feels: 'glad', lean: -36, head: 24, near: [62, 97], far: [70, 84], legs: [[90, 80], [142, 40]], hands: ['flat', 'open'], holding: [[48, 104], [62, 104]], seat: 'bath' },
  'slumped at a desk': { feels: 'asleep', lean: 60, head: 42, near: [8, 0], far: [0, 0], legs: SEAT, hands: ['open', 'flat'], touch: [undefined, [268, -78]], seat: 'desk', full: true, busy: true },
  typing: { lean: 10, head: 8, near: [0, 0], far: [0, 0], legs: SEAT, hands: ['flat', 'flat'], touch: [[116, -98], [132, -106]], turn: [70, 72], seat: 'table', by: 'typewriter', full: true, busy: true },
  'painting at an easel': { lean: 2, near: [0, 0], far: [24, 86], legs: STAND, hands: ['fist', 'fist'], touch: [[92, -196], undefined], by: 'easel', hand: 'near', takes: 'paintbrush', busy: true },
  'playing the cello': { feels: 'asleep', lean: 3, head: 4, near: [0, 0], far: [0, 0], legs: [[80, -4], [92, 14]], hands: ['fist', 'fist'], touch: [[58, -34], [110, -168]], seat: 'chair', by: 'cello', hand: 'near', takes: 'cello bow', busy: true },
};
