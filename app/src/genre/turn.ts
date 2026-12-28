/** A few sums with places and turns that the flight and the boards share. */
import { Euler, Quaternion, Vector3 } from 'three';
import type { Three } from './pack';

/** Where the middle of a book is, and how it is turned: round its height, forwards, sideways (applied in the order YXZ). */
export interface Pose {
  p: Three;
  e: Three;
}

export const TURN = 2 * Math.PI;
export const QUARTER = Math.PI / 2;
export const clamp = (v: number, low: number, high: number) => Math.min(high, Math.max(low, v));
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

const euler = new Euler(0, 0, 0, 'YXZ');
/** The turns of a book as three numbers that can be run through one after the other. */
export function turnsOf(q: Quaternion): Three {
  euler.setFromQuaternion(q, 'YXZ');
  return [euler.y, euler.x, euler.z];
}
export const quatOf = ([a, b, c]: Three, out = new Quaternion()) => out.setFromEuler(euler.set(b, a, c, 'YXZ'));

/** The same turn, written so that it is the nearest to another one. */
export const nearest = (angle: number, to: number) => angle - Math.round((angle - to) / TURN) * TURN;

export const about = (axis: 'x' | 'y' | 'z', angle: number) => new Quaternion().setFromAxisAngle(new Vector3(+(axis === 'x'), +(axis === 'y'), +(axis === 'z')), angle);

/** The place of the middle of a book, whose spine is there. */
export function middleFrom(spine: Three, q: Quaternion, deep: number): Three {
  const back = new Vector3(0, 0, -deep / 2).applyQuaternion(q);
  return [spine[0] + back.x, spine[1] + back.y, spine[2] + back.z];
}
