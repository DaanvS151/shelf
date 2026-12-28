/**
 * Which books stand in a genre's room, and where: rows with gaps, a few that lean, small piles that lie, and the best covers
 * on the stands. Always the same for the same books.
 */
import { Quaternion } from 'three';
import type { Id } from '../data/types';
import { chance } from '../twin/arrange';
import type { Board, Stand, Three } from './pack';
import { about, clamp, middleFrom, mix, QUARTER, turnsOf, type Pose } from './turn';

/** What has to be known of a book to give it a place. Sizes in metres. */
export interface Volume {
  id: Id;
  thick: number;
  high: number;
  deep: number;
  /** There is a picture of its front. */
  front: boolean;
  /** How many people know it. */
  known: number;
  writer?: string;
  year?: number;
}

export interface Placed extends Pose {
  id: Id;
  /** How much smaller than in the house, so that it fits. */
  scale: number;
  /** How far it goes back from its spine there: no further than the board. */
  deep: number;
  /** On which board it stands, or that it is on a stand. */
  on: number | 'stand';
  /** It lies on its side. */
  lies?: boolean;
}

export const MOST = 240; // books in one room; the others are in the wall of covers
const AIR = 0.0012; // between two books
const EDGE = 0.02; // at both ends of a board
const FRONT = 0.014; // so far behind the edge of the board the spines stand
const FULL = 0.9; // of a board
const ROOMY = 0.76; // how full the boards are when there is room enough: a bare shelf looks sad
const SHOWN = 0.4; // of a small genre at most this share stands with its cover to you

const long = ({ at, to }: Board) => Math.hypot(to[0] - at[0], to[2] - at[2]);
/** One size for all, as long as nearly all fit: a room in which every book is shrunk differently looks wrong. */
export function scaleFor(books: Volume[], boards: Board[]): number {
  const tall = books.map((b) => b.high).sort((a, b) => a - b);
  const usual = tall[Math.floor((tall.length - 1) * 0.92)] ?? 0.24;
  const room = Math.min(...boards.map((b) => b.high)) * 0.93;
  return clamp(room / usual, 0.72, 1);
}

/** What stands together: the books of one writer, by year; the best known writers first. */
function inOrder(books: Volume[]): Volume[] {
  const groups = new Map<string, Volume[]>();
  for (const b of books) {
    const key = b.writer ?? b.id;
    const group = groups.get(key);
    if (group) group.push(b);
    else groups.set(key, [b]);
  }
  const best = (g: Volume[]) => Math.max(...g.map((b) => b.known)) + g.length * 0.001;
  return [...groups.values()]
    .sort((a, b) => best(b) - best(a) || (a[0].id < b[0].id ? -1 : 1))
    .flatMap((g) => g.sort((a, b) => (a.year ?? 9999) - (b.year ?? 9999) || (a.id < b.id ? -1 : 1)));
}

/** The covers that are shown: those most people know, of as many writers as there are, and one that has no picture only if nothing else has. */
export function forStands(books: Volume[], stands: number): Volume[] {
  const most = Math.min(stands, Math.max(1, Math.round(books.length * SHOWN)));
  const best = [...books].sort((a, b) => Number(b.front) - Number(a.front) || b.known - a.known || chance(a.id) - chance(b.id));
  const chosen: Volume[] = [];
  const writers = new Set<string>();
  for (const strict of [true, false])
    for (const b of best) {
      if (chosen.length >= most) return chosen;
      if (chosen.includes(b) || (strict && b.writer && writers.has(b.writer))) continue;
      chosen.push(b);
      if (b.writer) writers.add(b.writer);
    }
  return chosen;
}

/** A place on a board, from its left end, before it is known where the gaps come. */
interface Bit {
  wide: number;
  put(x: number): { id: Id; x: number; y: number; roll: number; yaw: number; back: number; scale: number; lies?: boolean }[];
}

/** Those most people know come first: when there is no room for all, it is for them. */
export const bestFirst = <T extends Pick<Volume, 'id' | 'known' | 'front'>>(all: T[]): T[] => [...all].sort((a, b) => b.known - a.known || Number(b.front) - Number(a.front) || (a.id < b.id ? -1 : 1));

export interface Layout {
  places: Placed[];
  /** Books for which there was no room. */
  left: Id[];
  /** Those with their cover to you right before you, the best known first. */
  close: Id[];
}

const CLOSE = 2.3; // metres
const FOUR = 4;

/** The stands that somebody sees first come first: close by, and not off to the side. Gives how many of them are close. */
export function byNearness(stands: Stand[], [x, , z]: Three = [0, 1.5, 0], look = 0): { stands: Stand[]; close: number } {
  const far = ({ at }: Stand) => Math.hypot(at[0] - x, at[2] - z);
  const aside = ({ at }: Stand) => Math.max(0, Math.abs((Math.atan2(at[0] - x, z - at[2]) * 180) / Math.PI - look) - 24) * 0.08;
  const order = [...stands].sort((a, b) => far(a) + aside(a) - far(b) - aside(b));
  const close = order.findIndex((s) => far(s) > CLOSE || aside(s) > 1);
  return { stands: order, close: Math.min(FOUR, close < 0 ? order.length : close) };
}

export function place(all: Volume[], boards: Board[], given: Stand[], eye?: Three, look?: number): Layout {
  const { stands, close } = byNearness(given, eye, look);
  const books = bestFirst(all);
  const shown = forStands(books.slice(0, MOST), stands.length);
  const places: Placed[] = [];
  shown.forEach((b, n) => {
    const { at, turn, lean, high } = stands[n];
    const scale = Math.min(high / b.high, 1.15);
    const [round, back] = [(turn * Math.PI) / 180, (lean * Math.PI) / 180];
    // It stands on the middle of its foot with its cover to you, and leans back on what is behind it.
    const q = about('y', round).multiply(about('x', -back)).multiply(about('y', -QUARTER));
    const [h, t] = [b.high * scale, b.thick * scale];
    const off = (-Math.sin(back) * h) / 2;
    const p: Pose['p'] = [at[0] + Math.sin(round) * off, at[1] + (Math.cos(back) * h + Math.sin(back) * t) / 2, at[2] + Math.cos(round) * off];
    places.push({ id: b.id, p, e: turnsOf(q), scale, deep: b.deep * scale, on: 'stand' });
  });

  let rest = books.filter((b) => !shown.includes(b));
  const order = boards.map((_, n) => n).sort((a, b) => boards[a].rank - boards[b].rank);
  const scale = scaleFor(rest, boards);
  const wide = (b: Volume) => b.thick * scale + AIR;
  const usable = (n: number) => long(boards[n]) - 2 * EDGE;
  const room = order.reduce((sum, n) => sum + usable(n) * FULL, 0);
  let need = 0;
  rest = rest.filter((b, n) => n < MOST - shown.length && (need += wide(b)) <= room);
  need = rest.reduce((sum, b) => sum + wide(b), 0);

  // As many boards as it takes to stand there at ease; the first ones the fullest.
  let used = 0;
  for (let sum = 0; used < order.length && (sum += usable(order[used])) * ROOMY < need; ) used++;
  used = Math.min(order.length, used + 1);
  const total = order.slice(0, used).reduce((sum, n) => sum + usable(n), 0);
  const mean = need / total;
  const queue = inOrder(rest);
  order.slice(0, used).forEach((n, k) => {
    const lean = used > 1 ? 1 - (2 * k) / (used - 1) : 0; // 1 for the first, -1 for the last
    const share = clamp(mean + lean * Math.min(0.16, FULL - mean, mean * 0.4), 0, FULL + 0.03);
    const last = k === used - 1;
    const target = usable(n) * (last ? FULL + 0.05 : share);
    const here: Volume[] = [];
    for (let sum = 0; queue.length && sum + wide(queue[0]) / 2 < target && sum + wide(queue[0]) <= usable(n); ) {
      sum += wide(queue[0]);
      here.push(queue.shift()!);
    }
    places.push(...onBoard(here, boards[n], n, scale));
  });
  // What didn't come out even goes where there is still room at the end of a board.
  const there = new Set(places.map((p) => p.id));
  return { places, left: books.filter((b) => !there.has(b.id)).map((b) => b.id), close: shown.slice(0, close).map((b) => b.id) };
}

/** The books of one board: runs that stand, some that lean, a pile. */
export function onBoard(books: Volume[], board: Board, n: number, scale: number): Placed[] {
  if (!books.length) return [];
  const length = long(board) - 2 * EDGE;
  const seed = `${n}${books[0].id}`;
  const fits = (b: Volume) => Math.min(scale, (board.high * 0.94) / b.high);
  const stands = (b: Volume): Bit => {
    const k = fits(b);
    const t = b.thick * k;
    return { wide: t + AIR, put: (x) => [{ id: b.id, x: x + t / 2, y: (b.high * k) / 2, roll: 0, yaw: (chance(`${b.id}y`) - 0.5) * 0.02, back: FRONT + 0.01 * chance(b.id), scale: k }] };
  };
  const leans = (b: Volume, angle: number, first: boolean): Bit => {
    const k = Math.min(fits(b), (board.high * 0.95) / (b.high * Math.cos(angle) + b.thick * Math.sin(angle)));
    const [t, h] = [b.thick * k, b.high * k];
    const [c, s] = [Math.cos(angle), Math.sin(angle)];
    // The first one leans on a book that stands, the next ones lie against it: so far along the board as each is thick.
    const foot = first ? h * s : 0;
    return { wide: foot + t / c + AIR, put: (x) => [{ id: b.id, x: x + foot + (t * c - h * s) / 2, y: (h * c + t * s) / 2, roll: angle, yaw: 0, back: FRONT + 0.006 + 0.008 * chance(b.id), scale: k }] };
  };
  const pile = (list: Volume[]): Bit => {
    const sizes = [...list].sort((a, b) => b.high - a.high);
    const k = Math.min(scale, (length * 0.6) / sizes[0].high);
    const w = sizes[0].high * k;
    return {
      wide: w,
      put: (x) => {
        let y = 0;
        return sizes.map((b) => {
          const [t, h] = [b.thick * k, b.high * k];
          const at = { id: b.id, x: x + w / 2 + (chance(`${b.id}x`) - 0.5) * Math.max(0.006, (w - h) * 0.7), y: y + t / 2, roll: QUARTER, yaw: (chance(`${b.id}t`) - 0.5) * 0.12, back: FRONT + 0.012 + 0.014 * chance(b.id), scale: k, lies: true };
          y += t + 0.0006;
          return at;
        });
      },
    };
  };

  const upright = books.reduce((sum, b) => sum + b.thick * fits(b) + AIR, 0);
  let free = length - upright;
  // Runs: where one ends, there is a gap, or a pile, or both.
  const runs: Volume[][] = [];
  const queue = [...books];
  let lying: Volume[] | undefined;
  if (free > 0.26 && books.length >= 6) {
    const many = 3 + Math.floor(chance(`${seed}p`) * 3);
    // The most alike in height that stand side by side.
    let best = -1;
    let least = Infinity;
    for (let i = 1; i + many < queue.length; i++) {
      const part = queue.slice(i, i + many);
      const [tall, thick] = [part.map((b) => b.high), part.reduce((sum, b) => sum + b.thick, 0) * scale];
      const odd = Math.max(...tall) - Math.min(...tall) + 0.03 * chance(`${seed}${i}`);
      if (odd < least && thick < board.high * 0.72 && Math.max(...tall) * scale < length * 0.5) [best, least] = [i, odd];
    }
    if (best >= 0) {
      lying = queue.splice(best, many);
      runs.push(queue.splice(0, best));
      free -= Math.max(...lying.map((b) => b.high)) * scale - lying.reduce((sum, b) => sum + b.thick * fits(b) + AIR, 0);
    }
  }
  const cuts = free > 0.12 && queue.length > 7 ? 1 + Math.floor(chance(`${seed}c`) * 2) : 0;
  for (let i = cuts; i > 0 && queue.length > 5; i--) runs.push(queue.splice(0, clamp(Math.round((queue.length / (i + 1)) * mix(0.7, 1.35, chance(`${seed}${i}r`))), 3, queue.length - 2)));
  if (queue.length) runs.push(queue);

  const bits: (Bit | 'gap')[] = [];
  runs.forEach((run, r) => {
    const roomy = free / Math.max(1, runs.length);
    const slack = Math.min(2, Math.floor(run.length / 4), roomy > 0.05 ? 2 : 0);
    const many = slack && chance(`${seed}${r}l`) < 0.8 ? 1 + Math.floor(chance(`${seed}${r}m`) * slack) : 0;
    const angle = 0.12 + 0.13 * chance(`${seed}${r}a`);
    run.slice(0, run.length - many).forEach((b) => bits.push(stands(b)));
    // They lean on the last one that stands; it has to be tall enough for that.
    run.slice(run.length - many).forEach((b, i) => bits.push(leans(b, angle, i === 0)));
    if (lying && r === 0) bits.push('gap', pile(lying));
    if (r < runs.length - 1) bits.push('gap');
  });
  const used = bits.reduce((sum, b) => sum + (b === 'gap' ? 0 : b.wide), 0);
  let over = Math.max(0, length - used);
  const gaps = bits.filter((b) => b === 'gap').length;
  // Most of the room is at one end; the gaps get a hand's breadth each.
  const gap = gaps ? Math.min((over * 0.62) / gaps, 0.14) : 0;
  over -= gap * gaps;
  let x = EDGE + over * (chance(`${seed}s`) < 0.5 ? 0.12 : 0.55) * (gaps ? 1 : 0.6);

  const [dx, dz] = [(board.to[0] - board.at[0]) / long(board), (board.to[2] - board.at[2]) / long(board)];
  const way = Math.atan2(-dz, dx);
  const shrink = used > length ? length / used : 1; // no more than a hair: rounding, and what leans
  return bits.flatMap((bit): Placed[] => {
    if (bit === 'gap') {
      x += gap;
      return [];
    }
    const put = bit.put(x);
    x += bit.wide * shrink;
    return put.map(({ id, x: along, y, roll, yaw, back, scale: k, lies }) => {
      const book = books.find((b) => b.id === id)!;
      const q = about('y', way).multiply(lies ? about('y', yaw) : new Quaternion()).multiply(about('z', roll)).multiply(lies ? new Quaternion() : about('y', yaw));
      const spine: [number, number, number] = [board.at[0] + dx * along + dz * back, board.at[1] + y, board.at[2] + dz * along - dx * back];
      const deep = Math.min(book.deep * k, board.deep - 0.02);
      return { id, p: middleFrom(spine, q, deep), e: turnsOf(q), scale: k, deep, on: n, ...(lies && { lies }) };
    });
  });
}
