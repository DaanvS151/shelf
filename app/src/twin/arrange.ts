/**
 * Where every book is in the 3D view: as it really stands, or sorted.
 *
 * Metres. x runs to the right from the left edge of the bookcase, y up from the floor, and z
 * towards you; the front of the bookcase is z = 0.
 */
import { clothFor } from '../components/Cover';
import type { Library } from '../data/library';
import type { Compartment, Id, Item, Unit } from '../data/types';
import type { Placed } from './decor';
import { kindOf, NAMELESS, whatIs } from './decor/kinds';
import { ASKEW, sizeOf } from '../lib/geometry';

export type Order = 'real' | 'colour' | 'height' | 'author' | 'year';

export interface Solid {
  id: Id;
  item: Item;
  size: [thickness: number, height: number, depth: number];
  /** Photographed from the front: its picture is the cover, not the spine. */
  faceOut: boolean;
  colour: string;
  /** It lies on an ornament, such as a box: how high the top of that is, in metres from the floor. */
  on?: number;
}

/** Where the middle of the spine is, and how the book is turned (radians). */
export interface Pose {
  x: number;
  y: number;
  z: number;
  /** In the plane of the shelf: a quarter turn is a book lying down. */
  roll: number;
  /** Round its own height: a quarter turn back shows the front cover. */
  yaw: number;
  /** Shown thinner than measured, where it lies on another. */
  thick?: number;
}

/** What is written on a shelf when the books are sorted. */
export interface Plate {
  shelf: Id;
  text: string;
  x: number;
  y: number;
}

export interface Arrangement {
  poses: Map<Id, Pose>;
  plates: Plate[];
}

const MM = 0.001;
const FRONT = -0.022; // spines stand a little behind the edge of the shelf
const GAP = 0.0012;
const AIR = 0.01;
/** A row of books with the board above it. */
const ROW = 0.27;
/** How wide a pile of lying books is, with some air. */
const PILE = 0.23;
const QUARTER = Math.PI / 2;
const LOOK_AHEAD = 16;

/** A steady number from 0 to 1 for each book, for the small unevenness of real shelves. */
export function chance(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
}

const BOXY = /box|notebook|album|folder|binder|file|dvd|case|magazine/i;
const modelled = (item: Item) => !['standee', undefined].includes(kindOf(item));
/** What was taken for a book has the shape of one. */
const isBoxy = (item: Item) => item.is === NAMELESS || (BOXY.test(whatIs(item) ?? '') && !modelled(item));

/** What is printed on it. Nothing, as long as nobody knows what it is called. */
export const printed = (library: Library, item: Item) => library.bookOf(item)?.work.title ?? item.label ?? item.question?.candidate?.title ?? '';

/** Everything on a bookcase that has the shape of a book. Ornaments have their own shapes (decor/). */
export function solidsOf(library: Library, unit: Unit): Solid[] {
  return unit.compartments.flatMap((shelf) => {
    const all = library.itemsOn(shelf.id);
    const ornaments = all.filter((item) => item.kind === 'prop' && !isBoxy(item));
    return all.flatMap((item) => {
      if (ornaments.includes(item)) return [];
      const [t, h] = sizeOf(item).map((mm) => Math.max(3, mm) * MM);
      const deepest = Math.max(0.12, (shelf.depth ?? unit.depth) * MM - 0.05);
      const faceOut = Boolean(item.front) && !item.flat;
      const depth = Math.min(deepest, Math.max(0.095, h * 0.66));
      return {
        id: item.id,
        item,
        // What was measured much wider than any book is several of them, or one with its shadow.
        size: faceOut ? [0.028, h, t] : [Math.min(t, Math.max(0.03, h * 0.36)), h, depth],
        faceOut,
        colour: item.colour ?? clothFor(library.titleOf(item)),
        ...carriedBy(item, ornaments, unit.height),
      } satisfies Solid;
    });
  });
}

/** The ornament right below a book, if it is one that a book can lie on: its top is where the book begins. */
function carriedBy({ box }: Item, ornaments: Item[], tall: number): Pick<Solid, 'on'> {
  const tops = ornaments.flatMap(({ box: o }) =>
    box && o && Math.abs(o[1] - box[3]) < 14 && Math.min(box[2], o[2]) - Math.max(box[0], o[0]) > 0.6 * (box[2] - box[0]) ? (tall - o[1]) * MM : [],
  );
  return tops.length ? { on: Math.max(...tops) } : {};
}

/** Without the things that are drawn as a book already, such as a notebook: each thing is there once. */
export const withoutSolids = (ornaments: Placed[], solids: Solid[]): Placed[] => {
  const solid = new Set(solids.map((s) => s.id));
  return ornaments.filter((o) => !solid.has(o.id));
};

// ---------------------------------------------------------------------------- as it is

/** An ornament that takes its place on a shelf: left, bottom, right, top and depth. */
export type Footprint = [left: number, low: number, right: number, high: number, deep: number];

/** Books behind an ornament stand that much further back. */
const behind = (things: Footprint[], box: Item['box'] & object, tall: number) => {
  const [l, r, low, high] = [box[0] * MM, box[2] * MM, tall - box[3] * MM, tall - box[1] * MM];
  return Math.max(0, ...things.filter((t) => Math.min(r, t[2]) - Math.max(l, t[0]) > 0.006 && Math.min(high, t[3]) - Math.max(low, t[1]) > 0.012).map((t) => t[4]));
};

/** The shelf at this point of the bookcase, in metres. Boards belong to the shelf above them. */
export const shelfAt = (spaces: Space[], x: number, y: number): Id | undefined =>
  spaces.filter((s) => x >= s.left && x <= s.right && y < s.tallest).sort((a, b) => b.floor - a.floor).find((s) => y > s.floor - 0.03)?.shelf;

/** How far it slants, in degrees. A pile is level, also when its photo was taken a little askew. */
const tilt = ({ flat, lean = 0 }: Item) => (flat && Math.abs(lean) <= ASKEW ? 0 : lean);

export function asItIs(solids: Solid[], unit: Unit, things: Footprint[] = []): Arrangement {
  const poses = new Map<Id, Pose>();
  const tall = unit.height * MM;
  const later: Solid[] = [];
  const spaces = new Map(spacesOf(unit).map((s) => [s.shelf, s]));
  for (const s of solids) {
    const { box, flat } = s.item;
    if (!box) {
      later.push(s);
      continue;
    }
    // Measured edges can lie a little over a board; the book itself never does.
    const space = spaces.get(s.item.shelf);
    const inside = (from: number, to: number, low = -Infinity, high = Infinity) =>
      to - from > high - low ? (low + high) / 2 : Math.min(high - (to - from) / 2, Math.max(low + (to - from) / 2, (from + to) / 2));
    const x = inside(box[0] * MM, box[2] * MM, space?.left, space?.right);
    const y = inside(tall - box[3] * MM, tall - box[1] * MM, space?.floor, space?.tallest);
    const z = FRONT - 0.012 * chance(s.id) - Math.min(behind(things, box, tall), 0.16);
    if (s.faceOut) poses.set(s.id, { x: x - s.size[2] / 2, y, z: z - s.size[0] / 2, roll: 0, yaw: -QUARTER });
    else poses.set(s.id, { x, y, z, roll: (flat ? QUARTER : 0) - (tilt(s.item) * Math.PI) / 180 + (s.item.art?.flipped ? Math.PI : 0), yaw: 0 });
  }
  // Books put on a shelf by hand: we know the shelf, not the spot. They go where there is room.
  for (const s of later) {
    const space = spaces.get(s.item.shelf);
    if (!space) continue;
    const taken = solids
      .filter((o) => o.item.shelf === space.shelf && o.item.box)
      .map((o) => [o.item.box![0] * MM, o.item.box![2] * MM] as const)
      .concat(later.filter((o) => poses.has(o.id) && o.item.shelf === space.shelf).map((o) => {
        const p = poses.get(o.id)!;
        return [p.x - o.size[0] / 2, p.x + o.size[0] / 2] as const;
      }))
      .sort((a, b) => a[0] - b[0]);
    const [t, h] = s.size;
    let x = space.left;
    let found: number | undefined;
    for (const [from, to] of [...taken, [space.right, space.right] as const]) {
      if (from - x >= t + GAP && space.floor + h <= Math.min(space.roof(x), space.roof(x + t))) found = x + t / 2;
      if (found !== undefined) break;
      x = Math.max(x, to);
    }
    poses.set(s.id, { x: found ?? space.right - t, y: space.floor + h / 2, z: found ? FRONT : 0.012, roll: 0, yaw: 0 });
  }
  for (const space of spaces.values()) {
    unmix(space, solids, poses);
    settle(space, solids, poses);
  }
  return { poses, plates: [] };
}

/** What a book covers of the front of its shelf. */
export interface Block {
  id: Id;
  left: number;
  right: number;
  low: number;
  high: number;
  /** It leans or slants: nothing can stand on it. */
  slants?: boolean;
}

export const blocksOf = (solids: Solid[], poses: Map<Id, Pose>, shelf: Id): Block[] =>
  solids.flatMap((s) => {
    const p = poses.get(s.id);
    if (!p || s.item.shelf !== shelf) return [];
    const [measured, h, deep] = s.size;
    const t = p.thick ?? measured;
    if (s.faceOut) return { id: s.id, left: p.x, right: p.x + deep, low: p.y - h / 2, high: p.y + h / 2 };
    const [c, sn] = [Math.abs(Math.cos(p.roll)), Math.abs(Math.sin(p.roll))];
    const [w, up] = [(t * c + h * sn) / 2, (h * c + t * sn) / 2];
    return { id: s.id, left: p.x - w, right: p.x + w, low: p.y - up, high: p.y + up, ...(Math.min(c, sn) > 0.03 && { slants: true }) };
  });

/** What carries something here: the shelf, or the highest of the books right below it. */
export function footOf(space: Space, below: Block[], left: number, right: number, low: number): number {
  const carries = (b: Block) => b.high < low + 0.014 && Math.min(right, b.right) - Math.max(left, b.left) > 0.25 * Math.min(right - left, b.right - b.left);
  return Math.max(space.floor, ...below.filter(carries).map((b) => b.high));
}

/** A photo doesn't show everything, which leaves gaps. Nothing hangs in the air: from the lowest up, each comes down onto what carries it. */
function settle(space: Space, solids: Solid[], poses: Map<Id, Pose>) {
  const done: Block[] = [];
  const on = new Map(solids.map((s) => [s.id, s.on]));
  for (const b of blocksOf(solids, poses, space.shelf).sort((a, c) => a.low - c.low)) {
    const drop = b.low - Math.max(footOf(space, done, b.left, b.right, b.low), on.get(b.id) ?? 0);
    if (drop > 0.002) {
      const pose = poses.get(b.id)!;
      poses.set(b.id, { ...pose, y: pose.y - drop });
      b.low -= drop;
      b.high -= drop;
    }
    done.push(b);
  }
}

/** A slanted pile was measured in upright boxes, which overlap. Where two lying books do, each gives way half. */
function unmix(space: Space, solids: Solid[], poses: Map<Id, Pose>) {
  const lying = solids.filter((s) => s.item.flat && !s.faceOut && !tilt(s.item));
  const measured = new Map(lying.map((s) => [s.id, s.size[0]]));
  const pile = blocksOf(lying, poses, space.shelf).sort((a, b) => a.low + a.high - b.low - b.high);
  for (const [n, b] of pile.entries())
    for (const under of pile.slice(0, n)) {
      const both = under.high - b.low;
      if (both < 0.0005 || Math.min(under.right, b.right) - Math.max(under.left, b.left) < 0.5 * Math.min(under.right - under.left, b.right - b.left)) continue;
      const spare = (block: Block) => Math.max(0, block.high - block.low - 0.4 * measured.get(block.id)!); // something of it stays
      under.high -= Math.min(both / 2, spare(under));
      b.low += Math.min(both / 2, spare(b));
    }
  for (const b of pile) poses.set(b.id, { ...poses.get(b.id)!, y: (b.low + b.high) / 2, thick: b.high - b.low });
}

// ------------------------------------------------------------------------------ sorted

export function sorted(library: Library, solids: Solid[], unit: Unit, order: Exclude<Order, 'real'>): Arrangement {
  const queue = inOrder(library, solids, order);
  const rank = new Map(queue.map((s, n) => [s.id, n]));
  const poses = new Map<Id, Pose>();
  const plates: Plate[] = [];
  const spaces = spacesOf(unit);
  const width = (s: Solid) => (s.faceOut ? s.size[2] : s.size[0]) + GAP;
  const put = (s: Solid, x: number, y: number) => {
    // x and y are the left and the bottom of what you see
    const z = FRONT - 0.006 * chance(s.id);
    const [t, h] = s.size;
    if (s.faceOut) poses.set(s.id, { x, y: y + h / 2, z: z - t / 2, roll: 0, yaw: -QUARTER });
    else poses.set(s.id, { x: x + t / 2, y: y + h / 2, z, roll: 0, yaw: 0 });
  };
  const lay = (s: Solid, x: number, y: number) =>
    poses.set(s.id, { x: x + s.size[1] / 2, y: y + s.size[0] / 2, z: FRONT - 0.006 * chance(s.id), roll: QUARTER, yaw: 0 });

  const stands = (s: Solid, x: number, space: Space) =>
    x + width(s) <= space.right && space.floor + s.size[1] + AIR <= Math.min(space.roof(x), space.roof(x + width(s)));
  /** Taller than any shelf: it can only lie. */
  const giant = new Set(queue.filter((s) => !spaces.some((p) => stands(s, p.left + 0.003, p))).map((s) => s.id));
  const usable = (space: Space) => (space.right - space.left) * 0.975;
  /** What a tall compartment holds on top of its row: as many books again, for every row that would still fit. */
  const above = (space: Space) => usable(space) * Math.max(0, Math.floor((space.tallest - space.floor) / ROW) - 1);
  let need = queue.reduce((sum, s) => sum + (giant.has(s.id) ? 0 : width(s)), 0);
  let left = spaces.reduce((sum, s) => sum + usable(s) + above(s), 0);
  const take = (at: number, into: Solid[]) => {
    const [s] = queue.splice(at, 1);
    if (!giant.has(s.id)) need -= width(s);
    into.push(s);
    return s;
  };
  /** Lays books on top of the standing ones, in piles, until `quota` metres of shelf are won. */
  const pile = (space: Space, row: Stretch[], quota: number, into: Solid[]) => {
    let from = space.left + 0.004;
    while (queue.length && from < space.right - 0.1) {
      let y = -1;
      let long = 0;
      // Every pile its share, so they come out about as high.
      const later = quota - quota / Math.max(1, Math.floor((space.right - from) / PILE));
      for (;;) {
        const at = queue.slice(0, quota === Infinity ? queue.length : LOOK_AHEAD).findIndex((s) => {
          if (s.faceOut || (!giant.has(s.id) && quota <= (quota === Infinity ? 0 : later))) return false;
          const end = from + s.size[1];
          if (end > space.right || (long && s.size[1] > long * 1.12)) return false;
          const base = y >= 0 ? y : topOf(row, from, end, space.floor);
          return base + s.size[0] + AIR <= Math.min(space.roof(from), space.roof(end));
        });
        if (at < 0) break;
        const s = take(at, into);
        if (y < 0) [y, long] = [topOf(row, from, from + s.size[1], space.floor), s.size[1]];
        lay(s, from, y);
        y += s.size[0];
        quota -= width(s);
        row.push({ from, to: from + s.size[1], top: y });
      }
      from += long ? long + 0.03 : 0.05;
    }
  };
  const rows = new Map<Space, Stretch[]>();
  let unknown = 0; // shelves of books nobody could name: only the first says so
  for (const [n, space] of spaces.entries()) {
    const here: Solid[] = [];
    const row: Stretch[] = [];
    rows.set(space, row);
    let x = space.left + 0.003;
    for (;;) {
      // The next in line, or the first of the ones right behind it that fits here.
      const at = queue.slice(0, LOOK_AHEAD).findIndex((s) => !giant.has(s.id) && stands(s, x, space));
      if (at < 0) break;
      const s = take(at, here);
      put(s, x, space.floor);
      row.push({ from: x, to: x + width(s), top: space.floor + s.size[1] });
      x += width(s);
    }
    left -= usable(space) + above(space);
    // More books than fit side by side: on every shelf a few lie on top of the others.
    pile(space, row, above(space) + (Math.max(0, need - left) / (spaces.length - n)) * 1.6, here);
    if (here.length) {
      // From the first to the last in the order. One that was taken from further on, because it fitted here, doesn't count.
      const next = queue.length ? rank.get(queue[0].id)! : Infinity;
      const inTurn = here.filter((s) => rank.get(s.id)! < next).sort((a, b) => rank.get(a.id)! - rank.get(b.id)!);
      const words = inTurn.map((s) => plateWord(library, order, s)).filter(Boolean);
      const text = [...new Set([words[0], words.at(-1)])].filter(Boolean).join(' – ') || (order === 'colour' || unknown++ ? '' : 'Not known yet');
      if (text) plates.push({ shelf: space.shelf, text, x: space.left, y: space.floor });
    }
  }
  // Still some over: wherever a shelf has room on top, the lowest ones first.
  for (const space of [...spaces].reverse()) pile(space, rows.get(space)!, Infinity, []);
  // And whatever is left goes on top of the bookcase, as it would at home.
  const top = unit.height * MM;
  let x = 0.05;
  let y = top;
  for (const s of queue) {
    if (y - top > 0.22) [x, y] = [x + 0.29, top];
    lay(s, x, y);
    y += s.size[0];
  }
  return { poses, plates };
}

export function inOrder(library: Library, solids: Solid[], order: Exclude<Order, 'real'>): Solid[] {
  const keyed = solids.map((s) => ({ s, key: keyFor(library, s, order) }));
  return keyed
    .sort((a, b) => a.key[0] - b.key[0] || (a.key[1] < b.key[1] ? -1 : a.key[1] > b.key[1] ? 1 : 0) || a.key[2] - b.key[2])
    .map((k) => k.s);
}

function keyFor(library: Library, s: Solid, order: Order): [group: number, text: string | number, last: number] {
  const book = library.bookOf(s.item);
  if (order === 'colour') {
    const [light, chroma, hue] = lch(s.colour);
    if (chroma < 0.028) return [2, 0, -light];
    const step = Math.floor((((hue + 12) % 360) / 360) * 16);
    return [0, step, step % 2 ? light : -light];
  }
  if (order === 'height') return [0, -Math.round(s.size[1] * 200), lch(s.colour)[2]];
  if (order === 'year') return book?.work.year ? [0, book.work.year, 0] : [1, 0, lch(s.colour)[2]];
  const name = lastName(book?.authors[0]?.name);
  return name ? [0, `${name.toLowerCase()} ${book!.work.year ?? 9999} ${book!.work.title}`, 0] : [1, '', lch(s.colour)[2]];
}

function plateWord(library: Library, order: Order, s: Solid): string {
  // No book is that small: of these the photo shows a part.
  if (order === 'height') return s.size[1] < 0.1 ? '' : `${Math.round(s.size[1] * 100)} cm`;
  const book = library.bookOf(s.item);
  if (order === 'year') return book?.work.year ? String(book.work.year) : '';
  if (order === 'author') return lastName(book?.authors[0]?.name) ?? '';
  return '';
}

/** "J. R. R. Tolkien" → "Tolkien", "Ursula K. Le Guin" → "Le Guin", "Marita van der Vyver" → "Van der Vyver". */
export function lastName(name?: string): string | undefined {
  if (!name) return undefined;
  const words = name.replace(/,? (jr|sr|ii|iii)\.?$/i, '').split(/\s+/);
  let at = words.length - 1;
  while (at > 1 && /^(van|von|de|der|den|du|la|le|di|da|st\.?|ter|ten)$/i.test(words[at - 1])) at--;
  const found = words.slice(at).join(' ');
  return found.charAt(0).toUpperCase() + found.slice(1);
}

// ------------------------------------------------------------------------------ helpers

interface Stretch {
  from: number;
  to: number;
  top: number;
}

/** How high the books under this stretch reach. */
const topOf = (row: Stretch[], from: number, to: number, floor: number) =>
  Math.max(floor, ...row.filter((r) => r.to > from && r.from < to).map((r) => r.top));

export interface Space {
  shelf: Id;
  left: number;
  right: number;
  floor: number;
  /** The highest point under the roof. */
  tallest: number;
  roof: (x: number) => number;
}

/** The shelves in reading order: rows from the top, each from the left. */
export function spacesOf(unit: Unit): Space[] {
  const tall = unit.height * MM;
  const all = unit.compartments.map((shelf) => {
    const xs = shelf.polygon.map((p) => p[0]);
    const ys = shelf.polygon.map((p) => p[1]);
    return {
      shelf: shelf.id,
      left: Math.min(...xs) * MM,
      right: Math.max(...xs) * MM,
      floor: tall - Math.max(...ys) * MM,
      tallest: tall - Math.min(...ys) * MM,
      roof: roofOf(shelf, tall),
    };
  });
  all.sort((a, b) => b.floor - a.floor);
  const rows: Space[][] = [];
  for (const s of all) {
    const row = rows.at(-1);
    if (row && row[0].floor - s.floor < 0.12) row.push(s);
    else rows.push([s]);
  }
  return rows.flatMap((row) => row.sort((a, b) => a.left - b.left));
}

function roofOf(shelf: Compartment, tall: number): (x: number) => number {
  const points = shelf.polygon;
  return (metres) => {
    const x = metres / MM;
    let top = Infinity;
    points.forEach(([x0, y0], n) => {
      const [x1, y1] = points[(n + 1) % points.length];
      if (x < Math.min(x0, x1) - 0.5 || x > Math.max(x0, x1) + 0.5) return;
      if (Math.abs(x1 - x0) < 0.5) return;
      top = Math.min(top, y0 + ((y1 - y0) * (x - x0)) / (x1 - x0));
    });
    return top === Infinity ? 0 : tall - top * MM;
  };
}

/** Lightness, colourfulness and hue as the eye sees them (OKLCH). */
export function lch(hex: string): [light: number, chroma: number, hue: number] {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return [L, Math.hypot(A, B), ((Math.atan2(B, A) * 180) / Math.PI + 360) % 360];
}
