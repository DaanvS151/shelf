/** What the scissors know: hills, waves, clouds, trees. Every shape stands on y = 0 and is drawn around x = 0. */
import type { Outline, Ring } from './cut';

export type Dice = () => number;
/** The same book always gets the same paper. */
export function dice(seed: string): Dice {
  let h = 2166136261;
  for (let n = 0; n < seed.length; n++) h = Math.imul(h ^ seed.charCodeAt(n), 16777619);
  return () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const between = (d: Dice, low: number, high: number) => low + (high - low) * d();

export const line = (count: number, at: (t: number, n: number) => [number, number]): [number, number][] => Array.from({ length: count + 1 }, (_, n) => at(n / count, n));

/** A strip of land from left to right whose upper edge is `high(x)`. */
export const land = (half: number, high: (x: number) => number, steps = 48): Outline => ({ ring: [[-half, 0], ...line(steps, (t) => [-half + 2 * half * t, Math.max(0.01, high(-half + 2 * half * t))]), [half, 0]] });

/** Slow hills: a few waves of different length on each other. */
export function hills(d: Dice, half: number, low: number, high: number, rough = 1): Outline {
  const waves = [1, 2.1, 4.3].map((f) => ({ f: f * rough * between(d, 0.8, 1.25), p: between(d, 0, 7), a: 1 / f }));
  const total = waves.reduce((sum, w) => sum + w.a, 0);
  return land(half, (x) => low + ((high - low) * (waves.reduce((sum, w) => sum + w.a * Math.sin(x * w.f * 2 + w.p), 0) / total + 1)) / 2);
}

export const circle = (x: number, y: number, r: number, steps = 28, squash = 1): Ring => line(steps, (t) => [x + r * Math.cos(t * Math.PI * 2), y + r * squash * Math.sin(t * Math.PI * 2)]).slice(0, -1);

/** A cloud with a flat belly. */
export function cloud(d: Dice, x: number, y: number, wide: number, bumps = 5): Outline {
  const humps = Array.from({ length: bumps }, (_, k) => ({ x: x + ((k + 0.5) / bumps - 0.5) * wide * 0.86, r: (wide / bumps) * between(d, 0.6, 1) * (1.05 - Math.abs(k - (bumps - 1) / 2) * 0.16) }));
  const top = line(64, (t) => {
    const at = x + (t - 0.5) * wide;
    return [at, y + Math.max(0.004, ...humps.map((h) => (Math.abs(at - h.x) < h.r ? Math.sqrt(h.r ** 2 - (at - h.x) ** 2) : 0)))];
  });
  return { ring: [...top, [x + wide / 2, y - 0.012], [x - wide / 2, y - 0.012]] };
}

/** A row of waves with crests that lean over, as on old maps. */
export function waves(d: Dice, half: number, high: number, long: number): Outline {
  const start = d();
  return land(half, (x) => {
    const t = (((x / long + start) % 1) + 1) % 1;
    return high * (0.45 + 0.55 * Math.sin(Math.PI * t ** 0.62) ** 1.4);
  }, 90);
}

/** A fir, straight up at x. */
export function fir(d: Dice, x: number, high: number, y = 0): Outline {
  const wide = high * between(d, 0.2, 0.27);
  const tiers = high > 0.5 ? 6 : 5;
  const right: [number, number][] = [[wide * 0.09, 0], [wide * 0.09, high * 0.1]];
  for (let k = 0; k < tiers; k++) {
    const [a, b] = [high * (0.1 + (0.86 * k) / tiers), high * (0.1 + (0.86 * (k + 1)) / tiers)];
    const r = wide * (1 - k / (tiers + 0.4));
    right.push([r, a - high * 0.015], [r * 0.93, a + high * 0.02], [r * 0.42, b]);
  }
  return { ring: [...right.map(([a, b]) => [x + a, y + b] as const), [x, y + high], ...right.reverse().map(([a, b]) => [x - a, y + b] as const)] };
}

/** A box, for walls, doors and windows. */
export const box = (x: number, y: number, wide: number, high: number): Ring => [[x - wide / 2, y], [x + wide / 2, y], [x + wide / 2, y + high], [x - wide / 2, y + high]];
/** A door or window with a round top. */
export const arch = (x: number, y: number, wide: number, high: number, steps = 12): Ring => [[x - wide / 2, y], [x + wide / 2, y], ...line(steps, (t) => [x + (wide / 2) * Math.cos(t * Math.PI), y + high - wide / 2 + (wide / 2) * Math.sin(t * Math.PI)])];
/** A star with this many points. */
export const star = (x: number, y: number, r: number, points = 4, inner = 0.4): Ring => line(points * 2, (t, n) => [x + Math.cos(t * Math.PI * 2 + Math.PI / 2) * r * (n % 2 ? inner : 1), y + Math.sin(t * Math.PI * 2 + Math.PI / 2) * r * (n % 2 ? inner : 1)]).slice(0, -1);
