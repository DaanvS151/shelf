/** How somebody stands, sits or runs. Angles in degrees: 0 hangs straight down, 90 points to the front (the right), 180 straight up. */
export type Bend = [upper: number, lower: number];
export type HandKind = 'open' | 'fist' | 'point' | 'flat';
export type Spot = 'mouth' | 'chin' | 'eyes' | 'brow' | 'ear';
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
  seat?: 'chair' | 'bed' | 'table' | 'horse';
  /** Where a hand goes on the head, near and far: at the mouth, the eyes, the brow or the ear. */
  touch?: [Spot | undefined, Spot | undefined];
  /** The arms do something themselves, and what is held doesn't change that. */
  busy?: boolean;
  /** A person may stand like this without anybody asking for it. */
  plain?: boolean;
}
const STAND: [Bend, Bend] = [[-3, -5], [5, 2]];
const WIDE: [Bend, Bend] = [[-14, -16], [16, 10]];
const STRIDE: [Bend, Bend] = [[-10, -32], [17, 3]];
const SEAT: [Bend, Bend] = [[86, 2], [88, 10]];

export const POSES: Record<string, Pose> = {
  standing: { near: [-15, 2], far: [16, 22], legs: STAND, plain: true },
  waiting: { near: [-34, 38], far: [18, 12], legs: STAND, hands: ['fist', 'open'], plain: true },
  walking: { lean: 3, near: [-24, -14], far: [25, 40], legs: STRIDE, plain: true },
  running: { lean: 14, head: -6, near: [-58, 22], far: [44, 128], legs: [[-22, -88], [58, 6]], hands: ['fist', 'fist'], up: 10 },
  jumping: { lean: 6, head: -8, near: [-120, -150], far: [130, 160], legs: [[-30, -80], [62, 0]], up: 60 },
  dancing: { lean: -4, head: -4, near: [-105, -140], far: [120, 165], legs: [[-6, -4], [48, -18]] },
  marching: { near: [-30, -24], far: [35, 88], legs: [[-12, -30], [52, 10]], hands: ['fist', 'fist'] },
  sneaking: { lean: 24, head: -8, near: [18, 100], far: [50, 118], legs: [[-6, -58], [48, -6]], hands: ['open', 'open'] },
  climbing: { lean: 6, head: -16, near: [150, 172], far: [128, 160], legs: [[4, -18], [84, 4]], hands: ['fist', 'fist'], up: 30 },
  falling: { rot: -58, head: -10, near: [-110, -140], far: [150, 165], legs: [[38, 10], [70, 20]], up: 90 },
  flying: { rot: 72, head: -46, near: [-10, -4], far: [160, 170], legs: [[-8, -10], [2, -4]], up: 150 },
  sitting: { near: [22, 72], far: [36, 74], legs: SEAT, hands: ['flat', 'flat'], seat: 'chair' },
  'sitting on the ground': { lean: -6, head: 6, near: [44, 82], far: [52, 84], legs: [[122, 24], [112, 30]], hands: ['fist', 'fist'] },
  'at a table': { lean: 4, near: [28, 82], far: [44, 84], legs: SEAT, hands: ['flat', 'flat'], seat: 'table' },
  'in bed': { lean: -52, head: 22, near: [16, 62], far: [40, 66], legs: [[84, 88], [84, 88]], hands: ['flat', 'flat'], seat: 'bed' },
  lying: { lean: -86, head: -4, near: [78, 86], far: [70, 86], legs: [[86, 90], [92, 87]] },
  kneeling: { lean: 6, near: [16, 74], far: [30, 78], legs: [[2, -86], [84, 2]], hands: ['open', 'open'] },
  praying: { lean: 6, head: 16, near: [24, 118], far: [36, 124], legs: [[4, -88], [8, -86]], hands: ['flat', 'flat'], busy: true },
  crouching: { lean: 32, head: -22, near: [40, 74], far: [52, 70], legs: [[96, -30], [106, -20]] },
  crawling: { lean: 74, head: -44, near: [2, 6], far: [24, 10], legs: [[-4, -88], [26, -84]], hands: ['flat', 'flat'], busy: true },
  bowing: { lean: 48, head: 8, near: [20, 96], far: [-10, 2], legs: STAND },
  digging: { lean: 32, head: -4, near: [8, 38], far: [52, 40], legs: [[-10, -22], [34, -2]], hands: ['fist', 'fist'] },
  pushing: { lean: 26, head: -14, near: [62, 82], far: [70, 86], legs: [[-26, -44], [32, -10]], hands: ['flat', 'flat'], busy: true },
  pointing: { near: [-34, 38], far: [84, 88], legs: STAND, hands: ['fist', 'point'], busy: true },
  waving: { near: [-14, 2], far: [130, 172], legs: STAND, hands: ['open', 'open'] },
  'arms up': { head: -12, near: [-140, -168], far: [146, 166], legs: WIDE },
  'reaching out': { lean: 8, near: [-12, 6], far: [74, 84], legs: STRIDE, hands: ['open', 'flat'] },
  'arms crossed': { near: [6, 98], far: [18, -74], legs: STAND, hands: ['fist', 'fist'], busy: true, plain: true },
  'hands on hips': { near: [-46, 44], far: [48, -42], legs: WIDE, hands: ['fist', 'fist'], plain: true },
  'hands behind the back': { near: [-28, 26], far: [-10, -30], legs: STAND, hands: ['fist', 'fist'], plain: true },
  arguing: { lean: 9, near: [-40, 44], far: [62, 122], legs: STRIDE, hands: ['fist', 'point'], busy: true },
  talking: { near: [-10, 40], far: [38, 92], legs: STAND, hands: ['open', 'open'], plain: true },
  thinking: { head: 10, near: [26, 148], far: [22, -72], legs: STAND, hands: ['fist', 'fist'], touch: ['chin', undefined], busy: true, plain: true },
  crying: { lean: 8, head: 24, near: [40, 152], far: [52, 148], legs: STAND, hands: ['flat', 'flat'], touch: ['eyes', 'eyes'], busy: true },
  frightened: { lean: -12, head: -4, near: [36, 142], far: [62, 138], legs: [[-10, -14], [22, -8]], hands: ['open', 'open'], touch: ['mouth', undefined], busy: true },
  'looking out': { lean: 4, head: -4, near: [84, 158], far: [16, 20], legs: STAND, hands: ['flat', 'open'], touch: ['brow', undefined], busy: true },
  listening: { lean: 10, head: 6, near: [60, 176], far: [18, 20], legs: STAND, hands: ['open', 'open'], touch: ['ear', undefined], busy: true },
  fighting: { lean: 10, near: [34, 112], far: [74, 100], legs: [[-26, -34], [34, -6]], hands: ['fist', 'fist'] },
  throwing: { lean: -10, head: 4, near: [-96, -168], far: [76, 92], legs: [[-10, -14], [46, 8]], hands: ['fist', 'open'], busy: true },
  batting: { lean: 10, head: 2, near: [34, 122], far: [46, 128], legs: [[-18, -26], [30, -6]], hands: ['fist', 'fist'], busy: true },
  leading: { lean: 4, head: -6, near: [-60, -48], far: [140, 150], legs: STRIDE, hands: ['open', 'fist'] },
  shouting: { lean: 6, head: -10, near: [-20, 10], far: [70, 150], legs: STRIDE, hands: ['fist', 'flat'], touch: [undefined, 'mouth'], busy: true },
  drinking: { head: -14, near: [-14, 4], far: [50, 130], legs: STAND, hands: ['open', 'fist'], touch: [undefined, 'mouth'] },
  eating: { near: [18, 86], far: [44, 130], legs: SEAT, hands: ['flat', 'fist'], touch: [undefined, 'chin'], seat: 'table' },
  writing: { lean: 10, head: 10, near: [34, 78], far: [46, 84], legs: SEAT, hands: ['fist', 'flat'], seat: 'table' },
  riding: { lean: 4, near: [30, 72], far: [44, 74], legs: [[62, -14], [66, -6]], hands: ['fist', 'fist'], seat: 'horse' },
};
