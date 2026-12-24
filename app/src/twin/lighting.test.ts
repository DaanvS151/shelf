import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { estimate, gridOf, lamp, skyIn } from './estimate';
import { landsAt, tune, type Opening } from './hours';
import hours from './hours.json';
import { moods } from './light';
import { rebulbed } from './lighting';
import { deepOf, Probes, unpicked, type Shares, type Three } from './probes';
import { fitted, lampsOf, placeOf, type RoomFile, type ThingAt } from './room';

const box = { left: -0.6, right: 3, back: 4.5, ceiling: 2.7, slope: 0 };
const window: Opening = { at: [-0.6, 0.9, 2.3], across: [0, 0, -1.3], up: [0, 1.3, 0], panes: [2, 1, 0.06], lands: [[6.5, 0.3, 1.4, 0], [12.5, 0.4, 0, 0.8], [18.6, 1.7, 1.2, 0]] };
const grid = gridOf(box);
const things: ThingAt[] = [
  { id: 'table', kind: 'table', at: [1, 0, 2], turn: 90 },
  { id: 'lamp', kind: 'table-lamp', on: 'table', at: [0.2, 0.6, 0], light: { at: [0, 0.2, 0], radius: 0.02, colour: [1, 0.6, 0.3], watts: 15, late: true } },
];

/** The brightness on something at this point that faces this way. */
function light(layer: Float32Array, p: Vector3, way: Vector3): number {
  let [best, far] = [0, Infinity];
  const [nx, ny, nz] = grid.size;
  for (let z = 0; z < nz; z++)
    for (let y = 0; y < ny; y++)
      for (let x = 0; x < nx; x++) {
        const at = new Vector3(grid.low[0] + ((grid.high[0] - grid.low[0]) * x) / (nx - 1), grid.low[1] + ((grid.high[1] - grid.low[1]) * y) / (ny - 1), deepOf(grid, z));
        if (at.distanceTo(p) < far) [best, far] = [(z * ny + y) * nx + x, at.distanceTo(p)];
      }
  const side = [way.x > 0.5, way.x < -0.5, way.y > 0.5, way.y < -0.5, way.z > 0.5, way.z < -0.5].indexOf(true);
  return layer[(side * nx * ny * nz + best) * 3 + 1];
}

describe('things in a room', () => {
  it('stand on what carries them, and go along when that moves', () => {
    const at = new Vector3().setFromMatrixPosition(placeOf(things[1], things));
    expect(at.toArray().map((v) => +v.toFixed(3))).toEqual([1, 0.6, 1.8]);
    const moved = [{ ...things[0], at: [2, 0, 1] as Three, turn: 0 }, things[1]];
    expect(lampsOf(moved)[0].at.toArray().map((v) => +v.toFixed(3))).toEqual([2.2, 0.8, 1]);
  });

  it('keep their places when the bookcase is measured again', () => {
    const file = fitted({ format: 2, box, window, things } satisfies RoomFile, 1.1, 1);
    expect(file.box.right).toBeCloseTo(3.3);
    expect(file.things[0].at[0]).toBeCloseTo(1.1);
    expect(file.things[1].at).toEqual([0.2, 0.6, 0]);
  });
});

describe('a baked lamp with another bulb', () => {
  it('gives that much more, in the new colour, without a new bake', () => {
    expect(rebulbed([2, 2, 2], { watts: 20, colour: [1, 0.5, 0.5] }, [10, 5, 2.5])).toEqual([4, 4, 8]);
    expect(rebulbed([2, 2, 2], { watts: 20, colour: [1, 0.5, 0.5] })).toEqual([2, 2, 2]);
  });
});

describe('light that nobody baked', () => {
  const [p, up, left] = [new Vector3(1, 0.05, 1), new Vector3(0, 1, 0), new Vector3(-1, 0, 0)];
  it('is strongest near its lamp, and goes where the lamp goes', () => {
    const from = (x: number) => estimate(grid, box, lamp(new Vector3(x, 1, 1), { colour: [1, 0.6, 0.3], watts: 15 }));
    expect(light(from(1), p, up)).toBeGreaterThan(4 * light(from(2.8), p, up));
  });

  it('comes from the window by day', () => {
    const sky = estimate(grid, box, skyIn(window));
    const middle = new Vector3(1.2, 1.4, 1.7);
    expect(light(sky, middle, left)).toBeGreaterThan(3 * light(sky, middle, new Vector3(1, 0, 0)));
  });

  it('tells which way most of it comes from', () => {
    const probes = new Probes(grid);
    probes.mix(new Map(), { shares: new Map([['sky', [1, 1, 1]]]), layers: new Map([['sky', estimate(grid, box, skyIn(window))]]) });
    expect(probes.towards(new Vector3(2, 1.4, 1.7)).x).toBeLessThan(-0.8);
  });
});

describe('the pictures of the probes', () => {
  it('are read back where they were written', () => {
    const small = { ...grid, size: [2, 3, 2] as Three };
    const [width, height] = [12, 6];
    const data = new Uint8Array(width * height * 4);
    // Point x 1, y 2, layer 1, from below (side 3): the top row of a layer is written first.
    data[((height - 1 - (2 + 3)) * width + 3 * 2 + 1) * 4] = 255;
    const out = unpicked({ data, width, height }, small, 2);
    expect(out.indexOf(2)).toBe((((3 * 2 + 1) * 3 + 2) * 2 + 1) * 3);
    expect(out.reduce((a, b) => a + b)).toBe(2);
  });
});

describe('the hours', () => {
  const mood = moods();
  const lamps = [{ name: 'lamp-a' }, { name: 'lamp-b', late: true }, { name: 'lamp-c', day: 0.5 }];
  const at = (hour: number): Shares => tune(mood, hour, { opening: window, suns: [9, 12.5, 17], lamps });
  const all = (s?: Three) => s!.reduce((a, b) => a + b);

  it('light the lamps in the evening, and leave one on at night', () => {
    expect(all(at(13).get('lamp-a'))).toBe(0);
    expect(all(at(20).get('lamp-a'))).toBeGreaterThan(1);
    expect(all(at(23.5).get('lamp-a'))).toBe(0);
    expect(all(at(23.5).get('lamp-b'))).toBeGreaterThan(1);
  });

  it('leave a lamp on by day where the room asks for it, but not at night', () => {
    expect(all(at(13).get('lamp-c'))).toBeCloseTo(all(at(13).get('lamp-a')) + 0.5 * 1.5 * (hours.lamp[0] + hours.lamp[1]));
    expect(at(20).get('lamp-c')).toEqual(at(20).get('lamp-a'));
    expect(all(at(23.5).get('lamp-c'))).toBe(0);
  });

  it('share the bounced sun between the hours on either side', () => {
    for (const hour of [7, 9, 11, 12.5, 15, 17, 18]) {
      const shares = at(hour);
      const sum = [0, 1, 2].reduce((s, n) => s + all(shares.get(`sun-${n}`)), 0);
      expect(sum).toBeCloseTo(all(mood.sun.value.toArray() as Three) * hours.bounces, 5);
    }
    expect(all(at(12.5).get('sun-0'))).toBeCloseTo(0);
  });

  it('go by without a jump, midnight included', () => {
    let before = at(0);
    for (let hour = 0.05; hour <= 24; hour += 0.05) {
      const eye = mood.eye.value.clone();
      const now = at(hour);
      expect(mood.eye.value.distanceTo(eye), `the eye at ${hour.toFixed(2)}`).toBeLessThan(0.1);
      for (const [name, share] of now) share.forEach((v, n) => expect(Math.abs(v - before.get(name)![n]), `${name} at ${hour.toFixed(2)}`).toBeLessThan(name.startsWith('sun') ? 0.3 * hours.bounces : 0.45));
      before = now;
    }
  });

  it('give a room its own eye for the dark, and leave its day alone', () => {
    const eyeAt = (hour: number, dark?: Three) => (tune(mood, hour, { dark }), mood.eye.value.toArray());
    const dark: Three = [2.1, 2.3, 1.6];
    expect(eyeAt(20, dark)).toEqual(dark);
    expect(eyeAt(13, dark)).toEqual(eyeAt(13));
    expect(eyeAt(18.65, dark)[1]).toBeGreaterThan(eyeAt(18.65)[1]);
    expect(eyeAt(18.65, dark)[1]).toBeLessThan(dark[1]);
  });

  it('move the sun over the room without a break', () => {
    let before = landsAt(window, 6);
    for (let hour = 6; hour < 20; hour += 0.1) {
      const now = landsAt(window, hour);
      expect(now.distanceTo(before)).toBeLessThan(0.06);
      before = now;
    }
  });
});
