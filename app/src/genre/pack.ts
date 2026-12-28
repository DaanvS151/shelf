/** A genre's room as it comes: one file with its pictures and what stands where. How it is made: twin/genres. */
import { patient } from '../lib/patient';

export type Three = [x: number, y: number, z: number];

/** A board that books can stand on. Metres; x to the right, y up, z towards you. */
export interface Board {
  /** The front corners of the wood, on its top side. */
  at: Three;
  to: Three;
  /** How much room there is above it, and how deep it is. */
  high: number;
  deep: number;
  /** 1 is filled first. */
  rank: number;
}

/** A place for one book that shows its cover. */
export interface Stand {
  /** The middle of its foot. */
  at: Three;
  /** Degrees round its height, and backwards. */
  turn: number;
  lean: number;
  /** How tall a book may be there. */
  high: number;
}

export type Weather = 'rain' | 'snow' | 'stars' | 'none';
export type Airy = 'dust' | 'embers' | 'fireflies' | 'none';

export interface RoomFile {
  key: string;
  eye: Three;
  span: { lon: [number, number]; lat: [number, number] };
  look: [lon: number, lat: number];
  glowMax: number;
  lightMax: number;
  colour: string;
  boards: Board[];
  stands: Stand[];
  flames: [lon: number, lat: number, size: number][];
  air: Airy;
  window?: { quad: [lon: number, lat: number][]; weather: Weather };
}

export interface Pack {
  room: RoomFile;
  picture: Blob;
  glow: Blob;
  light: Blob;
  /** Metres from the eye, row by row from the top left. */
  depth: Float32Array;
  grid: [across: number, down: number];
}

/** One dot of depth for every degree, and one more at the end. */
export const gridOf = ({ lon, lat }: RoomFile['span']): [number, number] => [Math.round(lon[1] - lon[0]) + 1, Math.round(lat[1] - lat[0]) + 1];
const FAR = 30; // metres; what is further away stands still

const three = (v: unknown): v is Three => Array.isArray(v) && v.length === 3 && v.every(Number.isFinite);

/** Takes a pack apart. Throws when something is missing that the room can't do without. */
export function open(data: ArrayBuffer): Pack {
  const size = data.byteLength < 4 ? 0 : new DataView(data).getUint32(0, true);
  if (!size || size + 4 > data.byteLength) throw new Error('not a pack');
  const index = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 4, size))) as Record<string, [start: number, length: number]>;
  const part = (name: string) => {
    const [start, length] = index[name] ?? [];
    if (start === undefined || 4 + size + start + length > data.byteLength) throw new Error(`no ${name} in this pack`);
    return data.slice(4 + size + start, 4 + size + start + length);
  };
  const file = JSON.parse(new TextDecoder().decode(part('room.json'))) as Partial<RoomFile>;
  const boards = (file.boards ?? []).filter((b) => three(b.at) && three(b.to) && b.high > 0.05 && b.deep > 0.05 && Math.hypot(b.to[0] - b.at[0], b.to[2] - b.at[2]) > 0.1);
  const { lon, lat } = file.span ?? {};
  if (!three(file.eye) || !lon || !lat || !(lon[1] - lon[0] > 20) || !(lat[1] - lat[0] > 20) || !boards.length) throw new Error('this room says too little');
  const room: RoomFile = {
    key: file.key ?? '',
    eye: file.eye,
    span: { lon, lat },
    look: file.look ?? [0, 0],
    glowMax: file.glowMax ?? 0,
    lightMax: file.lightMax ?? 1,
    colour: file.colour ?? '#ffb070',
    boards,
    stands: (file.stands ?? []).filter((s) => three(s.at) && s.high > 0.05),
    flames: (file.flames ?? []).filter(three),
    air: file.air ?? 'none',
    window: file.window?.quad?.length === 4 ? file.window : undefined,
  };
  const raw = new Uint16Array(part('depth.bin'));
  const grid = gridOf(room.span);
  if (raw.length < grid[0] * grid[1]) throw new Error('the depth of this room is cut off');
  const depth = Float32Array.from({ length: grid[0] * grid[1] }, (_, n) => (raw[n] === 65535 ? FAR : Math.min(FAR, Math.max(0.2, raw[n] / 1000))));
  const picture = (name: string) => new Blob([part(name)], { type: 'image/webp' });
  return { room, picture: picture('room.webp'), glow: picture('glow.webp'), light: picture('light.webp'), depth, grid };
}

/** Where a pack is, next to the app itself. */
export const packAt = (key: string) => `${import.meta.env.BASE_URL}genres/${key}.bin`;

const asked = new Map<string, Promise<Pack>>();
/** The last two stay: whoever comes back from a book is there at once. */
const STAYS = 2;

export function askPack(url: string): Promise<Pack> {
  const known = asked.get(url);
  if (known) return known;
  const work = patient(async () => {
    const answer = await fetch(url);
    // Where there is no such file the server sends its first page.
    if (!answer.ok || /html/.test(answer.headers.get('content-type') ?? '')) throw new Error(`${url}: ${answer.status}`);
    return open(await answer.arrayBuffer());
  }, undefined, [700, 2500]);
  asked.set(url, work);
  for (const old of [...asked.keys()].slice(0, -STAYS)) asked.delete(old);
  work.catch(() => asked.get(url) === work && asked.delete(url));
  return work;
}
