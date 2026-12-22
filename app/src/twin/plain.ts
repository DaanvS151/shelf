/** A simple room for a bookcase nobody has modelled: its own shelves, a wall and a floor. */
import { BufferAttribute, BufferGeometry, Color, DataTexture, Group, Mesh, ShapeUtils, Vector2, Vector3, type Texture } from 'three';
import type { Point, Unit } from '../data/types';
import { moods } from './light';
import { styleOf } from './made';
import { picture, surface, type RoomModel } from './room';

const MM = 0.001;
const STYLES: Record<string, [colour: number[], map?: string]> = {
  'painted-black': [[1, 1, 1], 'paint-black'],
  'stained-pine': [[1, 1, 1], 'pine'],
  pine: [[1, 1, 1], 'pine'],
  'dark-wood': [[0.5, 0.42, 0.36], 'pine'],
  grey: [[0.24, 0.24, 0.25]],
  white: [[0.8, 0.79, 0.76]],
};

/** Triangles with a brightness at every corner. */
class Pile {
  position: number[] = [];
  normal: number[] = [];
  tile: number[] = [];
  glow: number[] = [];

  quad(corners: [number, number, number][], normal: [number, number, number], glow: number[], tile = 0.9) {
    for (const n of [0, 1, 2, 0, 2, 3]) this.point(corners[n], normal, glow[n], tile);
  }

  point(p: [number, number, number], normal: [number, number, number], glow: number, tile = 0.9) {
    this.position.push(...p);
    this.normal.push(...normal);
    const [a, b] = Math.abs(normal[1]) > 0.5 ? [p[0], p[2]] : Math.abs(normal[0]) > 0.5 ? [p[1], p[2]] : [p[0], p[1]];
    this.tile.push(a / tile, b / tile);
    this.glow.push(glow, 0);
  }

  geometry(): BufferGeometry {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.position), 3));
    g.setAttribute('normal', new BufferAttribute(new Float32Array(this.normal), 3));
    g.setAttribute('tile', new BufferAttribute(new Float32Array(this.tile), 2));
    g.setAttribute('glow', new BufferAttribute(new Float32Array(this.glow), 2));
    return g;
  }
}

export function shapeOf(unit: Unit): { frame: Pile; wall: Pile; floor: Pile } {
  const [W, H, D] = [unit.width * MM, unit.height * MM, unit.depth * MM];
  const up = ([x, y]: Point) => new Vector2(x * MM, H - y * MM);
  const outline = (unit.outline ?? [[0, 0], [unit.width, 0], [unit.width, unit.height], [0, unit.height]] as Point[]).map(up);
  const holes = unit.compartments.map((c) => c.polygon.map(up));
  const frame = new Pile();
  // the front edges of all boards, in one piece
  const rim = ShapeUtils.isClockWise(outline) ? [...outline].reverse() : outline;
  const gaps = holes.map((h) => (ShapeUtils.isClockWise(h) ? h : [...h].reverse()));
  const points = [rim, ...gaps].flat();
  for (const face of ShapeUtils.triangulateShape(rim, gaps)) for (const n of face) frame.point([points[n].x, points[n].y, 0], [0, 0, 1], 0.95);
  // inside each compartment: its boards run back into the dark
  for (const hole of holes) {
    const inside = ShapeUtils.isClockWise(hole) ? [...hole].reverse() : hole;
    inside.forEach((a, n) => {
      const b = inside[(n + 1) % inside.length];
      const long = Math.hypot(b.x - a.x, b.y - a.y);
      if (long < 1e-4) return;
      const normal: [number, number, number] = [-(b.y - a.y) / long, (b.x - a.x) / long, 0];
      const front = 0.72 + 0.2 * normal[1];
      frame.quad([[a.x, a.y, 0], [b.x, b.y, 0], [b.x, b.y, -D], [a.x, a.y, -D]], normal, [front, front, 0.16, 0.16]);
    });
    for (const face of ShapeUtils.triangulateShape(inside, [])) for (const n of face) frame.point([inside[n].x, inside[n].y, -D + 0.004], [0, 0, 1], 0.2);
  }
  // the outside
  rim.forEach((a, n) => {
    const b = rim[(n + 1) % rim.length];
    const long = Math.hypot(b.x - a.x, b.y - a.y);
    if (long < 1e-4) return;
    frame.quad([[a.x, a.y, 0], [a.x, a.y, -D], [b.x, b.y, -D], [b.x, b.y, 0]], [(b.y - a.y) / long, -(b.x - a.x) / long, 0], [0.7, 0.4, 0.4, 0.7]);
  });
  const wall = new Pile();
  const floor = new Pile();
  const side = 2.2;
  const N = 14;
  const at = (n: number, from: number, to: number) => from + ((to - from) * n) / N;
  const near = (x: number, y: number) => {
    const [dx, dy] = [Math.max(0, -x, x - W), Math.max(0, y - H)];
    return 0.98 - 0.42 * Math.exp(-(dx * dx + dy * dy) / 0.03) - 0.1 * Math.min(1, Math.hypot(dx, dy) / 2);
  };
  for (let i = 0; i < N; i++)
    for (let j = 0; j < N; j++) {
      const [x0, x1] = [at(i, -side, W + side), at(i + 1, -side, W + side)];
      const [y0, y1] = [at(j, 0, H + 1.4), at(j + 1, 0, H + 1.4)];
      wall.quad([[x0, y0, -D - 0.006], [x1, y0, -D - 0.006], [x1, y1, -D - 0.006], [x0, y1, -D - 0.006]], [0, 0, 1], [near(x0, y0), near(x1, y0), near(x1, y1), near(x0, y1)], 1.3);
      const [z0, z1] = [at(j, -D - 0.006, 4.5), at(j + 1, -D - 0.006, 4.5)];
      const lit = (x: number, z: number) => {
        const [dx, dz] = [Math.max(0, -x, x - W), Math.max(0, z)];
        return 0.85 - 0.5 * Math.exp(-(dx * dx + dz * dz) / 0.05) - 0.25 * Math.min(1, z / 4.5);
      };
      floor.quad([[x0, 0, z1], [x1, 0, z1], [x1, 0, z0], [x0, 0, z0]], [0, 1, 0], [lit(x0, z1), lit(x1, z1), lit(x1, z0), lit(x0, z0)]);
    }
  return { frame, wall, floor };
}

export async function plainRoom(unit: Unit, signal: AbortSignal): Promise<RoomModel> {
  const mood = moods();
  const [colour, map] = STYLES[await styleOf(unit, signal)] ?? STYLES.white;
  const get = (name: string) => picture(`${import.meta.env.BASE_URL}rooms/${name}.webp`, { colour: true, repeat: true, signal });
  const [wood, plaster, boards] = await Promise.all([map ? get(map) : undefined, get('plaster'), get('pine')]);
  const shape = shapeOf(unit);
  const group = new Group();
  const kept: { dispose: () => void }[] = [plaster, boards, ...(wood ? [wood] : [])];
  const add = (pile: Pile, name: string, options: Parameters<typeof surface>[2]) => {
    const [geometry, material] = [pile.geometry(), surface(mood, name, { ...options, drawn: true })];
    kept.push(geometry, material);
    group.add(new Mesh(geometry, material));
  };
  add(shape.frame, map ?? 'white', { map: wood, colour, indoors: true });
  add(shape.wall, 'wall', { map: plaster });
  add(shape.floor, 'boards', { map: boards, colour: [0.85, 0.85, 0.85] });
  const even = flat([176, 178, 180]);
  const warm = flat([172, 150, 126]);
  mood.dayAround.value = even;
  mood.eveningAround.value = warm;
  return {
    group,
    mood,
    bounds: { left: -1.9, right: unit.width * MM + 1.9, back: 4.4, ceiling: Math.max(2.6, unit.height * MM + 0.4), slope: 0 },
    unit: { width: unit.width * MM, height: unit.height * MM },
    spines: {
      day: { value: even },
      evening: { value: warm },
      scale: { value: new Vector2(1.9, 1.9) },
      open: { day: new Color(0.62, 0.63, 0.64), evening: new Color(0.6, 0.41, 0.25) },
    },
    fixtures: [],
    from: { day: new Vector3(-1.2, 2.3, 2.6), evening: new Vector3((unit.width * MM) / 2 + 0.4, 2.4, 1.6) },
    ready: async () => {},
    dispose: () => kept.forEach((k) => k.dispose()),
  };
}

function flat(rgb: [number, number, number]): Texture {
  const texture = new DataTexture(new Uint8Array([...rgb, 255]), 1, 1);
  texture.needsUpdate = true;
  return texture;
}
