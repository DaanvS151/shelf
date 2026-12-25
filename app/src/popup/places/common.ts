/** What the places are made with. */
import { between, circle, cloud, line, star, type Dice } from '../draw';
import type { Ring } from '../cut';
import type { Mood } from '../mood';
import { blend } from '../colour';
import type { Card, Layer, Setting } from '../scene';

export interface Making {
  /** For this one scene: every call gives another number from 0 to 1, and the same ones the next time. */
  d: Dice;
  mood: Mood;
  /** Somebody will stand in it: then they need something to stand on. */
  peopled?: boolean;
  /** Somebody lies in a bed, and brings it along. */
  abed?: boolean;
}
export interface Place {
  /** For whoever chooses: when is it this place? A few words. */
  when: string;
  /** Under a roof. */
  inside?: boolean;
  make: (making: Making) => Setting;
}

/** Everything is drawn between -0.93 and 0.93: beyond that is the edge of the page. */
export const HALF = 0.93;

/**
 * A fold with cards on it. `degrees`: 74 to 82, the higher the flatter. At the back the crease comes towards the reader
 * (-1) and in front it goes away from them (1): so nothing sticks out of the book when it shuts.
 */
export const sheet = (z: number, cards: Card[], degrees = z < -0.2 ? 80 : 78, way: 1 | -1 = z < -0.2 ? -1 : 1): Layer => ({ z, wing: (degrees * Math.PI) / 180, way, cards });

/** How high the sky is at x: a sheet with a round upper edge. */
const skyAt = (x: number, high: number) => high * (0.72 + 0.28 * Math.sin(((x + HALF) / HALF / 2) * Math.PI) ** 0.6);

/** A moon with a bite out of it: round the outside, and back along the circle that bit. */
function sickle(x: number, y: number, r: number): Ring {
  const [far, by, bite] = [0.42 * r, 0.3, 0.84 * r]; // how far away that circle is, in which direction, and how large
  const out = Math.acos((r * r + far * far - bite * bite) / (2 * r * far));
  const back = Math.acos((bite * bite + far * far - r * r) / (2 * bite * far));
  const [u, v] = [x + far * Math.cos(by), y + far * Math.sin(by)];
  const round = (cx: number, cy: number, size: number, from: number, to: number) => (t: number): [number, number] => [cx + size * Math.cos(from + (to - from) * t), cy + size * Math.sin(from + (to - from) * t)];
  return [...line(30, round(x, y, r, by + out, by - out + 2 * Math.PI)), ...line(24, round(u, v, bite, by + Math.PI + back, by + Math.PI - back)).slice(1, -1)];
}

/** The sky at the very back, with the sun or the moon, the stars, and clouds that drift. Put more cards on it with `more` (lift 0.04 to 0.06). */
export function heaven({ d, mood }: Making, { high = 1.3, clouds = mood.weather === 'clear' ? 2 : 4, sun = true, more = [] }: { high?: number; clouds?: number; sun?: boolean; more?: Card[] } = {}): Layer {
  const night = mood.time === 'night';
  const ring: Ring = [[-HALF, 0], ...line(44, (t) => [HALF * (2 * t - 1), skyAt(HALF * (2 * t - 1), high)]), [HALF, 0]];
  const cards: Card[] = [{ shapes: [{ ring }], tone: { top: mood.top, low: mood.low, high: high * 0.8, glow: night ? 0.25 : 0.4 } }];
  // Behind the first sheet lie two more, each a little smaller and paler, so that one looks into it.
  for (const [n, part] of [0.84, 0.66].entries()) {
    const edge = line(44, (t): [number, number] => { const x = HALF * (2 * t - 1); return [x, skyAt(x, high) * part - 0.05 * (1 - Math.abs(x)) + 0.012 * Math.sin(x * 7 + n * 2.4 + d() * 0.02)]; });
    cards.push({ shapes: [{ ring: [[-HALF, 0], ...edge, [HALF, 0]] }], tone: { top: blend(mood.top, mood.low, 0.3 + n * 0.3), low: mood.low, high: high * part, glow: night ? 0.3 : 0.42 }, lift: 0.004 + n * 0.005, thick: 0.004 });
  }
  const covered = mood.weather !== 'clear' && mood.weather !== 'wind';
  const side = d() < 0.5 ? -1 : 1;
  const at: [number, number] = [side * between(d, 0.24, 0.5), high * (night || mood.time === 'day' ? between(d, 0.62, 0.7) : between(d, 0.5, 0.6))];
  const r = night ? between(d, 0.1, 0.135) : between(d, 0.12, 0.17);
  if (night && !covered) {
    const stars = Array.from({ length: 64 }, () => ({ x: between(d, -0.86, 0.86), y: between(d, 0.4, 0.93) * high, r: between(d, 0.006, 0.016) }));
    const shapes = stars.filter((s) => Math.hypot(s.x - at[0], s.y - at[1]) > r * 1.5 && s.y < skyAt(s.x, high) - 0.04).map((s) => ({ ring: star(s.x, s.y, s.r) }));
    cards.push({ shapes, tone: { top: '#fff0c0', glow: 1.6 }, lift: 0.015, thick: 0.002 });
  }
  if (sun && mood.weather !== 'rain' && mood.weather !== 'storm') {
    const crescent = night && d() < 0.4;
    const shape = crescent ? sickle(...at, r) : circle(...at, r, 40);
    cards.push({ shapes: [{ ring: shape }], tone: { top: mood.sun, glow: night ? 1.4 : 0.9 }, lift: 0.03, part: 'sun', shine: { at, wide: r * 7, much: night ? 0.7 : 0.4, colour: mood.sun } });
  }
  for (let n = 0; n < clouds; n++) {
    const wide = between(d, 0.38, 0.66);
    const x = Math.max(between(d, 0.1, 0.55), wide / 2 + 0.03) * (n % 2 ? side : -side); // not over the crease, that would cut it in two
    const y = high * between(d, covered ? 0.52 : 0.46, 0.74);
    const pale = blend(night ? mood.haze : '#fffaf0', mood.low, between(d, 0.1, 0.4));
    cards.push({ shapes: [cloud(d, x, Math.min(y, skyAt(Math.min(HALF, Math.abs(x) + wide / 2), high) - wide * 0.2), wide)], tone: { top: covered ? blend(pale, mood.top, 0.45) : pale, low: blend(pale, mood.top, 0.35), high: y + 0.12, glow: 0.12 }, lift: 0.07 + n * 0.025, part: `cloud${n}`, move: { how: 'drift', far: 0.03, takes: 13 + n * 4, after: n * 5 } });
  }
  return sheet(-0.6, [...cards, ...more], 80);
}
