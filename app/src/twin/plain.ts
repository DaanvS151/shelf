/** A simple room for a bookcase nobody has modelled: its own shelves, a wall and a floor. */
import { Group, Mesh } from 'three';
import type { Unit } from '../data/types';
import { carcassOf, Pile } from './carcass';
import { openUp, type Opening } from './hours';
import { moods } from './light';
import { Lighting } from './lighting';
import { styleOf } from './made';
import { kindOf, lampsOf, surface, type Look, type RoomModel, type ThingAt } from './room';

const MM = 0.001;
const SIDE = 2.2; // how far the room goes on beside the bookcase
const BACK = 4.5;
const ceilingOf = (high: number) => Math.max(2.6, high + 0.4);
const STYLES: Record<string, Look> = {
  'painted-black': { colour: [0.02, 0.02, 0.022], rough: 0.38 },
  'stained-pine': { image: 'pine', rough: 0.4 },
  pine: { image: 'pine', rough: 0.4 },
  'dark-wood': { image: 'pine', colour: [0.5, 0.42, 0.36], rough: 0.4 },
  grey: { colour: [0.24, 0.24, 0.25], rough: 0.7 },
  white: { colour: [0.8, 0.79, 0.76], rough: 0.7 },
};

/** The wall behind it and the floor before it; the rest is quiet, but closed: you can turn round in it. */
function roundIt(unit: Unit): { wall: Pile; floor: Pile } {
  const [W, H, D] = [unit.width * MM, unit.height * MM, unit.depth * MM];
  const wall = new Pile();
  const floor = new Pile();
  const [side, back, top] = [SIDE, BACK, ceilingOf(H)];
  const N = 14;
  const at = (n: number, from: number, to: number) => from + ((to - from) * n) / N;
  const near = (x: number, y: number) => {
    const [dx, dy] = [Math.max(0, -x, x - W), Math.max(0, y - H)];
    return 0.98 - 0.42 * Math.exp(-(dx * dx + dy * dy) / 0.03) - 0.1 * Math.min(1, Math.hypot(dx, dy) / 2);
  };
  for (let i = 0; i < N; i++)
    for (let j = 0; j < N; j++) {
      const [x0, x1] = [at(i, -side, W + side), at(i + 1, -side, W + side)];
      const [y0, y1] = [at(j, 0, top), at(j + 1, 0, top)];
      wall.quad([[x0, y0, -D - 0.006], [x1, y0, -D - 0.006], [x1, y1, -D - 0.006], [x0, y1, -D - 0.006]], [0, 0, 1], [near(x0, y0), near(x1, y0), near(x1, y1), near(x0, y1)], 1.3);
      const [z0, z1] = [at(j, -D - 0.006, back), at(j + 1, -D - 0.006, back)];
      const lit = (x: number, z: number) => {
        const [dx, dz] = [Math.max(0, -x, x - W), Math.max(0, z)];
        return 0.85 - 0.5 * Math.exp(-(dx * dx + dz * dz) / 0.05) - 0.25 * Math.min(1, z / back);
      };
      floor.quad([[x0, 0, z1], [x1, 0, z1], [x1, 0, z0], [x0, 0, z0]], [0, 1, 0], [lit(x0, z1), lit(x1, z1), lit(x1, z0), lit(x0, z0)]);
    }
  const [l, r, f] = [-side, W + side, -D - 0.006];
  wall.quad([[l, 0, back], [l, 0, f], [l, top, f], [l, top, back]], [1, 0, 0], [0.7, 0.8, 0.86, 0.74], 1.3);
  wall.quad([[r, 0, f], [r, 0, back], [r, top, back], [r, top, f]], [-1, 0, 0], [0.8, 0.7, 0.74, 0.86], 1.3);
  wall.quad([[r, 0, back], [l, 0, back], [l, top, back], [r, top, back]], [0, 0, -1], [0.66, 0.66, 0.72, 0.72], 1.3);
  wall.quad([[l, top, f], [r, top, f], [r, top, back], [l, top, back]], [0, -1, 0], [0.9, 0.9, 0.78, 0.78], 1.3);
  return { wall, floor };
}

/** Every home has a window to one side and a lamp. */
const windowOf = (wide: number): Opening => ({
  at: [-1.9, 0.9, 2.6], across: [0, 0, -1.3], up: [0, 1.3, 0], panes: [2, 1, 0.05],
  lands: [[6.5, wide * 0.3, 1.5, 0], [9, wide * 0.45, 0.8, 0], [12.5, 0, 0, 0.9], [14.5, wide * 0.5, 0, 0.5], [17, wide * 0.6, 0.7, 0], [18.6, wide * 0.8, 1.2, 0]],
  sky: 90,
});

export async function plainRoom(unit: Unit, hour: number, signal: AbortSignal): Promise<RoomModel> {
  const mood = moods();
  const paint = STYLES[await styleOf(unit, signal)] ?? STYLES.white;
  const wood = await kindOf('pine');
  const { wall, floor } = roundIt(unit);
  const group = new Group();
  const kept: { dispose: () => void }[] = [];
  const add = (pile: Pile, name: string, options: Parameters<typeof surface>[2]) => {
    const [geometry, material] = [pile.geometry(), surface(mood, name, { ...options, drawn: true })];
    kept.push(geometry, material);
    group.add(new Mesh(geometry, material));
  };
  add(carcassOf(unit), 'frame', { look: paint, ...(paint.image && { map: wood }), indoors: true });
  add(wall, 'wall', { look: { colour: [0.66, 0.63, 0.57], rough: 0.75 } });
  add(floor, 'boards', { look: { colour: [0.85, 0.85, 0.85], rough: 0.6 }, map: wood });
  const size = { width: unit.width * MM, height: unit.height * MM };
  const bounds = { left: -SIDE, right: size.width + SIDE, back: BACK, ceiling: ceilingOf(size.height), slope: 0 };
  const window = windowOf(size.width);
  const things: ThingAt[] = [{ id: 'lamp', kind: 'wire-lamp', at: [size.width / 2 + 0.4, bounds.ceiling - 0.5, 1.6], light: { at: [0, -0.02, 0], bulb: 0.036, radius: 0.012, colour: [1, 0.62, 0.3], watts: 36, late: true } }];
  const lamps = lampsOf(things);
  openUp(mood, window);
  const light = new Lighting(mood, { box: bounds, window, lamps, unit: size }, {}, undefined, '', signal);
  light.set(hour);
  kept.push(light);
  return { group, mood, bounds, plan: { box: bounds, things }, boxes: {}, aside: () => ({ value: 0 }), unit: size, window, things, lamps, light, dispose: () => kept.forEach((k) => k.dispose()) };
}
