/** A bookcase drawn from its measurements alone, with how open every spot lies at its corners. */
import { BufferAttribute, BufferGeometry, ShapeUtils, Vector2 } from 'three';
import type { Point, Unit } from '../data/types';

const MM = 0.001;

/** Triangles with a brightness at every corner. */
export class Pile {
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

export function carcassOf(unit: Unit): Pile {
  const [H, D] = [unit.height * MM, unit.depth * MM];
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
  return frame;
}

/** Whether these are the same shelves, to a centimetre. */
export function sameShelves(unit: Unit, shelves: Point[][]): boolean {
  return unit.compartments.length === shelves.length && unit.compartments.every(({ polygon }, n) => polygon.length === shelves[n].length && polygon.every(([x, y], k) => Math.hypot(x - shelves[n][k][0], y - shelves[n][k][1]) < 10));
}
