/** The ornaments on a bookcase and in its room: which ones there are, where they stand, and who makes them. */
import type { Library } from '../../data/library';
import type { Id, Item, Unit } from '../../data/types';
import { picture } from '../../api';
import { kindOf, whatIs } from './kinds';
import type { Maker, Spec } from './kit';

/** Each is fetched when it is needed for the first time. */
const MAKERS: Record<string, () => Promise<{ default: Maker }>> = {
  standee: () => import('./standee'),
  ball: () => import('./ball'),
  buddha: () => import('./buddha'),
  butterflies: () => import('./butterflies'),
  chess: () => import('./chess'),
  clock: () => import('./clock'),
  fireflies: () => import('./fireflies'),
  flowers: () => import('./flowers'),
  freshener: () => import('./freshener'),
  keys: () => import('./keys'),
  musicbox: () => import('./musicbox'),
  owl: () => import('./owl'),
  pen: () => import('./pen'),
};

export const canMake = (kind?: string): kind is string => kind !== undefined && kind in MAKERS;
export const maker = async (kind: string): Promise<Maker> => (await MAKERS[kind]()).default;

/** Something of the room itself that can be tapped, as the room's file lists it. */
export interface Fixture {
  kind: string;
  /** Its foot, in the metres of the room as it was made. */
  at: [x: number, y: number, z: number];
  /** Round its own height, in radians. */
  turn?: number;
  size: [width: number, height: number, depth: number];
}

export interface Placed {
  id: Id;
  /** What it stands for in the library: itself, all the pieces of the chess set, or what was seen on the shelves of something in the room. */
  of: Id[];
  spec: Spec;
  at: [x: number, y: number, z: number];
  turn: number;
  /** On a shelf it stands just behind the edge, however deep it turns out to be. */
  onShelf: boolean;
  /** Rows of small pieces of it that stand on the shelves, in the metres of the room. */
  rows: [x: number, y: number, z: number][][];
}

const MM = 0.001;

export function specOf(item: Item, deepest = 0.24): Spec | undefined {
  const name = kindOf(item);
  if (item.kind !== 'prop' || !name) return undefined;
  const kind = canMake(name) ? name : 'standee';
  const [x0, y0, x1, y1] = item.box ?? [0, 0, 100, 150];
  return { kind, label: item.label ?? '', size: [(x1 - x0) * MM, (y1 - y0) * MM], deepest, colour: item.colour, photo: item.image && picture(item.image, 400) };
}

/** Everything that can be tapped here, the large things in the room first: those are seen from the door. Chess pieces are one ornament, whether or not a table stands ready for them. */
export function ornamentsOf(library: Library, unit: Unit, fixtures: Fixture[], scale: { wide: number; tall: number }): Placed[] {
  const tall = unit.height * MM;
  const onShelves: Placed[] = [];
  const inRoom: Placed[] = [];
  const chess: Item[] = [];
  const seen = new Map<string, Id[]>(); // of what stands in the room itself
  for (const shelf of unit.compartments) {
    for (const item of library.itemsOn(shelf.id)) {
      const kind = item.kind === 'prop' ? kindOf(item) : undefined;
      if (!kind || !item.box) continue;
      if (kind !== 'chess' && fixtures.some((f) => f.kind === kind)) {
        seen.set(kind, [...(seen.get(kind) ?? []), item.id]);
        continue;
      }
      if (kind === 'chess') {
        chess.push(item);
        continue;
      }
      const spec = specOf(item, (shelf.depth ?? unit.depth) * MM - 0.03);
      if (spec) onShelves.push({ id: item.id, of: [item.id], spec, at: [((item.box[0] + item.box[2]) / 2) * MM, tall - item.box[3] * MM, 0], turn: 0, onShelf: true, rows: [] });
    }
  }
  for (const f of fixtures) {
    if (!canMake(f.kind)) continue;
    const at: [number, number, number] = [f.at[0] * scale.wide, f.at[1] * scale.tall, f.at[2] * scale.wide];
    const spec: Spec = { kind: f.kind, label: '', size: [f.size[0], f.size[1]], deepest: f.size[2] };
    const turn = f.turn ?? 0;
    const placed: Placed = { id: `room-${f.kind}`, of: f.kind === 'chess' ? chess.map((p) => p.id) : (seen.get(f.kind) ?? []), spec, at, turn, onShelf: false, rows: [] };
    if (f.kind === 'chess') {
      if (!chess.length) continue;
      const stands = rowsOf(chess, tall);
      placed.rows = Object.values(stands);
      // The maker works in the metres of the ornament itself.
      const [c, s] = [Math.cos(-turn), Math.sin(-turn)];
      spec.spots = Object.fromEntries(
        Object.entries(stands).map(([name, row]) => [name, row.map(([x, y, z]) => [c * (x - at[0]) + s * (z - at[2]), y - at[1], -s * (x - at[0]) + c * (z - at[2])] as [number, number, number])]),
      );
    }
    inRoom.push(placed);
  }
  return [...inRoom, ...onShelves];
}

/** Where the chess pieces stand in their two rows: sixteen each, from the left, just before the books. */
function rowsOf(pieces: Item[], tall: number): Record<string, [number, number, number][]> {
  const out: Record<string, [number, number, number][]> = {};
  const board = /board/i;
  const dark = pieces.filter((p) => /black|dark/i.test(whatIs(p) ?? '') && !board.test(whatIs(p) ?? ''));
  const light = pieces.filter((p) => !dark.includes(p) && !board.test(whatIs(p) ?? ''));
  for (const [name, row] of [['dark', dark], ['light', light]] as const) {
    if (!row.length) continue;
    const left = Math.min(...row.map((p) => p.box![0]));
    const right = Math.max(...row.map((p) => p.box![2]));
    const foot = Math.max(...row.map((p) => p.box![3]));
    const each = (right - left) / 16;
    out[name] = Array.from({ length: 16 }, (_, n) => [(left + each * (n + 0.5)) * MM, tall - foot * MM, -0.02]);
  }
  return out;
}
