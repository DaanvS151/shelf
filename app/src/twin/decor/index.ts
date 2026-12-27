/** The ornaments on a bookcase and in its room: which ones there are, where they stand, and who makes them. */
import type { Library } from '../../data/library';
import type { Id, Item, Unit } from '../../data/types';
import { picture } from '../../api';
import { kindOf } from './kinds';
import type { Maker, Spec } from './kit';

/** Each is fetched when it is needed for the first time. */
const MAKERS: Record<string, () => Promise<{ default: Maker }>> = {
  standee: () => import('./standee'),
  librarian: () => import('./librarian'),
  bookbox: () => import('./bookbox'),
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

/** Something living that belongs to the room itself, where its description puts it. */
export interface Fixture {
  kind: string;
  /** Its foot. */
  at: [x: number, y: number, z: number];
  /** Round its own height, in radians. */
  turn?: number;
  size: [width: number, height: number, depth: number];
  /** What it stands on: that goes with it when it steps aside. */
  on?: string;
  /** It steps aside when we come to the shelves. */
  front?: boolean;
}

export interface Placed {
  id: Id;
  /** What it stands for in the library: itself, all the pieces of the chess set, or nothing when it belongs to the room. */
  of: Id[];
  spec: Spec;
  at: [x: number, y: number, z: number];
  turn: number;
  /** It stands before the bookcase, and fades when we come close to the shelves. */
  front?: boolean;
  /** On a shelf it stands just behind the edge, however deep it turns out to be. */
  onShelf: boolean;
  /** What steps aside together with it. */
  with?: string;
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
export function ornamentsOf(library: Library, unit: Unit, fixtures: Fixture[], without: string[] = []): Placed[] {
  const tall = unit.height * MM;
  const onShelves: Placed[] = [];
  const inRoom: Placed[] = [];
  const chess: Item[] = [];
  for (const shelf of unit.compartments) {
    for (const item of library.itemsOn(shelf.id)) {
      const kind = item.kind === 'prop' ? kindOf(item) : undefined;
      if (!kind || !item.box || without.includes(kind)) continue;
      if (kind === 'chess') {
        chess.push(item);
        continue;
      }
      const spec = specOf(item, (shelf.depth ?? unit.depth) * MM - 0.03);
      if (spec) onShelves.push({ id: item.id, of: [item.id], spec, at: [((item.box[0] + item.box[2]) / 2) * MM, tall - item.box[3] * MM, 0], turn: 0, onShelf: true });
    }
  }
  for (const f of fixtures) {
    if (!canMake(f.kind)) continue;
    const { at } = f;
    const spec: Spec = { kind: f.kind, label: '', size: [f.size[0], f.size[1]], deepest: f.size[2] };
    const chessmen = f.kind === 'chess' ? chess.map((p) => p.id) : [];
    if (f.kind === 'chess' && !chessmen.length) continue;
    inRoom.push({ id: `room-${f.kind}`, of: chessmen, spec, at, turn: f.turn ?? 0, front: f.front, with: f.on ?? f.kind, onShelf: false });
  }
  return [...inRoom, ...onShelves];
}
