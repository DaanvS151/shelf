import { describe, expect, it } from 'vitest';
import type { Unit } from '../data/types';
import type { Pose, Solid } from '../twin/arrange';
import { fallsOf, halvesOf } from './halves';

const unit = {
  id: 'u', width: 2000, height: 1000, depth: 300, appearance: { board_colour: '#222222' },
  compartments: [
    { id: 'a', polygon: [[20, 20], [990, 20], [990, 980], [20, 980]] },
    { id: 'b', polygon: [[1010, 20], [1980, 20], [1980, 980], [1010, 980]] },
  ],
} as unknown as Unit;
const lying = (id: string, x: number, low: number): [string, { solid: Solid; pose: Pose }] => [id, { solid: { id, size: [0.03, 0.2, 0.13], colour: '#aa3322' } as Solid, pose: { x, y: low + 0.015, z: -0.02, roll: Math.PI / 2, yaw: 0 } }];
const pile = new Map([lying('one', 0.5, 0.02), lying('two', 0.5, 0.05), lying('three', 0.5, 0.08), lying('far', 1.5, 0.02)]);
const floors = [{ left: 0.02, right: 0.99, floor: 0.02, tallest: 0.98 }, { left: 1.01, right: 1.98, floor: 0.02, tallest: 0.98 }];

describe('the bookcase in two halves', () => {
  it('has everything on its own side of the seam, and a side where they meet', () => {
    const { left, right } = halvesOf(unit, pile, 1, new Set());
    const xs = (f: typeof left) => f.position.filter((_, n) => n % 3 === 0);
    expect(Math.max(...xs(left))).toBeCloseTo(1, 6);
    expect(Math.min(...xs(right))).toBeCloseTo(1, 6);
    expect(left.position.length % 9).toBe(0);
    expect(left.fall.length / 2).toBe(left.position.length / 3);
    expect(Math.min(...left.position.filter((_, n) => n % 3 === 2))).toBeCloseTo(-0.3, 6);
  });
  it('lets fall what lay on a book that left, and nothing else', () => {
    const falls = fallsOf(pile, floors, new Set(['one']));
    expect([...falls.keys()].sort()).toEqual(['three', 'two']);
    expect(falls.get('two')!.far).toBeCloseTo(0.03, 5);
    expect(falls.get('three')).toMatchObject({ on: ['one'] });
    expect(falls.get('three')!.far).toBeCloseTo(0.03, 5);
    expect(fallsOf(pile, floors, new Set(['one', 'two'])).get('three')!.far).toBeCloseTo(0.06, 5);
    expect(fallsOf(pile, floors, new Set(['three', 'far'])).size).toBe(0);
  });
});
