import { describe, expect, it, vi } from 'vitest';
import { restNear, stepOf } from './Held';

vi.mock('../lib/router', () => ({ carriedAs: () => undefined, reducedMotion: () => true })); // needs a browser

describe('a book that is let go', () => {
  const [front, spine, back] = [20, 90, 160].map(restNear);

  it('comes to rest with its cover, its spine or its back in view', () => {
    expect(front).toBeLessThan(45);
    expect(spine).toBe(90);
    expect(back).toBeGreaterThan(135);
    expect(back).toBeLessThan(180);
  });

  it('goes the short way, however often it went round', () => {
    for (const turns of [-720, -360, 0, 360, 1080]) {
      for (let angle = 0; angle < 360; angle += 15) expect(Math.abs(restNear(turns + angle) - turns - angle)).toBeLessThanOrEqual(90);
      expect(restNear(turns + 95)).toBe(turns + 90);
    }
  });

  it('stays when it already lies still', () => {
    for (const rest of [front, spine, back]) expect(restNear(rest)).toBe(rest);
  });
});

it('never lets time run backwards, or take a leap', () => {
  expect(stepOf(1000, 1016)).toBeCloseTo(0.016);
  expect(stepOf(1000, 940)).toBe(0);
  expect(stepOf(1000, 9000)).toBe(0.032);
});
