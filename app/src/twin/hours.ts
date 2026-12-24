/**
 * The light of every hour: how much comes from the sky, from each lamp and from the sun (or the
 * moon), and where the sun stands. Every source is baked apart; light adds up, so any hour is a
 * sum of them.
 */
import { Matrix4, Vector2, Vector3, Vector4 } from 'three';
import hours from './hours.json';
import type { Moods } from './light';
import type { Shares, Three } from './probes';

/** What somebody can choose; by itself the light follows the clock. */
export const MOODS = { morning: 9, afternoon: 17, evening: 20, night: 23.5 } as const;
export type MoodName = keyof typeof MOODS;

/** The hour it is, as 17.5 for half past five. */
export const hourNow = (now = new Date()) => now.getHours() + now.getMinutes() / 60;

export const moodAt = (hour: number): MoodName => (hour < 5.5 || hour >= 22 ? 'night' : hour < 13 ? 'morning' : hour < 18.5 ? 'afternoon' : 'evening');

/** A window that the sun comes through: an opening in a wall or a roof, in metres. */
export interface Opening {
  /** A corner of it, and the way to the next ones. */
  at: [number, number, number];
  across: [number, number, number];
  up: [number, number, number];
  /** How many panes, across and up, and how wide the wood between them is. */
  panes?: [across: number, up: number, wood: number];
  /** Bars that cross in front of it: how far apart, and how thick. */
  bars?: [apart: number, thick: number];
  /** A sliding gate before it, along the window: on both sides of where its leaves meet the first bar and how far apart they are; how wide its wood is. */
  gate?: { sides: [from: number, apart: number][]; meets: number; upright: number; stile: number; frame: number };
  /** How much of the sun its glass and what grows outside let through. */
  clear?: number;
  /** How much of the sky's light is left in here when it is dark outside: little, if the daylight comes through another room. */
  dusk?: number;
  /** Where in the room the middle of the light lands, by the hour. */
  lands: [hour: number, x: number, y: number, z: number][];
  /** How strong the sky before it is, in Blender's watts. */
  sky?: number;
}

interface Key {
  sky: Three;
  /** The lamps, and those of them that stay on when everybody has gone to bed. */
  lamp: number;
  late: number;
  sun: Three;
  /** What is seen through the window. */
  outside: Three;
  /** 0: the lamps are off, 1: it is dark outside. */
  evening: number;
  /** How the eye gets used to it: how light, how much light that takes, and how deep the shadows stay. */
  eye: Three;
}
/** The Blender side reads the same file for its goal pictures. */
const KEYS = hours.keys as unknown as [hour: number, key: Key][];
/** An eye, or a camera, takes a warm lamp for nearly white. */
const LAMP = hours.lamp as Three;
/** By day it isn't used to it: then a lamp is as warm as it is. */
const WARM = (LAMP[0] + LAMP[1]) / 2;
/** Where the sun falls it is so much brighter than a picture can show: there it is held back, but the room gets all that bounces off. */
const BOUNCES = hours.bounces;
const MOON = 8.5; // so many hours after the sun it stands in the same place

const between = (a: number, b: number, t: number) => a + (b - a) * t;

/** The two entries of a day's list round this hour, and how far it is from one to the other. The list goes round. */
function around<T extends [number, ...unknown[]]>(list: T[], hour: number): [T, T, number] {
  const next = list.findIndex(([h]) => h > hour);
  const [a, b] = next > 0 ? [list[next - 1], list[next]] : [list.at(-1)!, list[0]];
  const long = (b[0] - a[0] + 24) % 24 || 24;
  return [a, b, ((hour - a[0] + 24) % 24) / long];
}

/** Where the middle of the sunlight falls at this hour. */
export function landsAt({ lands }: Opening, hour: number): Vector3 {
  const [p, q, along] = around(lands, Math.min(Math.max(hour, lands[0][0]), lands.at(-1)![0] - 1e-6));
  return new Vector3(between(p[1], q[1], along), between(p[2], q[2], along), between(p[3], q[3], along));
}

/** Gives a room the light of this hour, and says how much each source gives. `suns`: the hours the light of the sun was baked for, `dark`: the eye of the evening in this room. */
export function tune(mood: Moods, hour: number, { opening, suns = [], dark, lamps = [] }: { opening?: Opening; suns?: number[]; dark?: Three; lamps?: { name: string; late?: boolean; day?: number; evening?: number }[] } = {}): Shares {
  hour = ((hour % 24) + 24) % 24;
  const [[, a], [, b], t] = around(KEYS, hour);
  const three = (key: 'sky' | 'sun' | 'outside' | 'eye') => a[key].map((v, n) => between(v, b[key][n], t)) as Three;
  mood.evening.value = between(a.evening, b.evening, t);
  const sky = three('sky').map((v) => v * between(1, opening?.dusk ?? 1, mood.evening.value)) as Three;
  const shares: Shares = new Map([['sky', sky]]);
  for (const { name, late, day = 0, evening = 1 } of lamps) {
    const key = late ? 'late' : 'lamp';
    const on = Math.max(between(a[key], b[key], t) * evening, day * (1 - mood.evening.value));
    shares.set(name, LAMP.map((v) => between(WARM, v, mood.evening.value) * on) as Three);
  }
  mood.sky.value.set(...sky);
  mood.lamp.value = between(a.lamp, b.lamp, t);
  mood.outside.value.set(...three('outside'));
  mood.eye.value.set(...(three('eye').map((v, n) => between(v, dark?.[n] ?? v, mood.evening.value)) as Three));
  if (!opening) return shares;
  const sun = three('sun').map((v) => v * (opening.clear ?? 1)) as Three;
  mood.sun.value.set(...sun);
  const [first, last] = [opening.lands[0][0], opening.lands.at(-1)![0]];
  const day = hour >= first - 1 && hour <= last + 1 ? hour : (hour - MOON + 24) % 24;
  const stands = Math.min(last, Math.max(first, day));
  const land = landsAt(opening, stands);
  const middle = new Vector3(...opening.at).addScaledVector(new Vector3(...opening.across), 0.5).addScaledVector(new Vector3(...opening.up), 0.5);
  mood.sunWay.value.copy(middle).sub(land).normalize();
  mood.landed.value.copy(land);
  // Of what has bounced there are a few hours; between them one becomes the other.
  suns.forEach((at, n) => {
    const [before, after] = [suns[n - 1] ?? -Infinity, suns[n + 1] ?? Infinity];
    const share = Math.min(1, Math.max(0, stands < at ? (n ? (stands - before) / (at - before) : 1) : n < suns.length - 1 ? (after - stands) / (after - at) : 1));
    shares.set(`sun-${n}`, sun.map((v) => v * share * BOUNCES) as Three);
  });
  return shares;
}

/** What the shader needs to know about the window. */
export function openUp(mood: Moods, opening: Opening) {
  const [across, up] = [new Vector3(...opening.across), new Vector3(...opening.up)];
  const [wide, high] = [across.length(), up.length()];
  mood.windowAt.value.set(...opening.at);
  mood.windowAcross.value.copy(across.normalize());
  mood.windowUp.value.copy(up.normalize());
  mood.windowSize.value.set(wide, high);
  const [n, m, wood] = opening.panes ?? [1, 1, 0.05];
  mood.panes.value.set(wide / n, high / m, wood / 2);
  const { gate } = opening;
  mood.bars.value.set(...(gate ? [0, 0] : (opening.bars ?? [0, 0])) as [number, number]);
  if (gate) {
    mood.gateWood.value.set(gate.upright / 2, gate.meets, gate.stile, gate.frame);
    mood.gateStep.value.set(...(gate.sides.flat() as [number, number, number, number]));
  }
}

export const skies = () => ({
  sky: { value: new Vector3(1, 1, 1) },
  /** How far the lamps are on. */
  lamp: { value: 0 },
  outside: { value: new Vector3(4.2, 4.2, 4.2) },
  eye: { value: new Vector3(1.65, 1.3, 0.95) },
  sun: { value: new Vector3(0, 0, 0) },
  /** Towards the sun. */
  sunWay: { value: new Vector3(0, 1, 0) },
  /** Where the middle of its light lands. */
  landed: { value: new Vector3() },
  windowAt: { value: new Vector3() },
  windowAcross: { value: new Vector3(1, 0, 0) },
  windowUp: { value: new Vector3(0, 1, 0) },
  windowSize: { value: new Vector2(1, 1) },
  panes: { value: new Vector3(1, 1, 0) },
  bars: { value: new Vector2(0, 0) },
  gateWood: { value: new Vector4() },
  gateStep: { value: new Vector4(0, 1, 0, 1) },
  /** What stands in the way of the sun, seen from the sun (see sun.ts). */
  /** How the four looks at its shadow lie round a point: turn it, and they fall between the ones before. */
  sunTurn: { value: new Vector2(1, 0.41) },
  sunMap: { value: null as unknown },
  toSun: { value: new Matrix4() },
});
