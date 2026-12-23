import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { moods } from './light';
import { Air } from './sun';

describe('the air in the sunlight', () => {
  const bounds = { left: 0, right: 2, back: 3, ceiling: 2.5, slope: 0 };
  const steps = (air: Air, n: number) => Array.from({ length: n }, () => air.step(0.1, 1, 1));

  it('comes and goes softly, and then costs nothing', () => {
    const mood = moods();
    mood.sun.value = new Vector3(5, 4, 3);
    const air = new Air(mood, bounds);
    expect(steps(air, 20)).toEqual([...Array(7).fill(true), ...Array(13).fill(false)]);
    expect(air.group.visible).toBe(true);
    air.tires = true;
    expect(air.step(0.1, 1, 1)).toBe(true);
    expect(air.group.visible).toBe(true);
    expect(steps(air, 10).at(-1)).toBe(false);
    expect(air.group.visible).toBe(false);
  });

  it('stands still while nothing is shown, and goes on from there', () => {
    const mood = moods();
    mood.sun.value = new Vector3(5, 4, 3);
    const air = new Air(mood, bounds);
    const { time } = air['own'];
    steps(air, 10);
    air.stir(false, 400);
    expect(time.value).toBe(0);
    air.stir(true, 400);
    expect(time.value).toBeCloseTo(0.06);
  });

  it('is not there without the sun', () => {
    const mood = moods();
    mood.sun.value = new Vector3(0, 0, 0);
    const air = new Air(mood, bounds);
    expect(air.step(0.1, 1, 1)).toBe(false);
    expect(air.group.visible).toBe(false);
  });
});
