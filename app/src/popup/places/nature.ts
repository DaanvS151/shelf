/** Places out of doors, away from people. */
import { between, fir, hills, waves } from '../draw';
import type { Outline } from '../cut';
import type { Card, Layer } from '../scene';
import { HALF, heaven, sheet, type Place } from './common';

const sea: Place = {
  when: 'on the open sea, a voyage, far from land',
  make: (making) => {
    const { d, mood } = making;
    const row = (z: number, high: number, colour: string, far: number, after: number): Layer =>
      sheet(z, [{ shapes: [waves(d, HALF, high, between(d, 0.24, 0.34))], tone: { ...mood.tone(colour, far), low: mood.tone(colour, far + 0.1).top, high: 0.16 }, move: { how: 'drift', far: 0.028, takes: 5 + after, after } }], 80);
    return {
      layers: [
        heaven(making, { more: [{ shapes: [hills(d, HALF * 0.98, 0.1, 0.32, 1.2)], tone: mood.tone('#4d6a78', 0.8), lift: 0.045 }] }),
        row(-0.34, 0.21, '#2f6690', 0.5, 0),
        row(0.02, 0.17, '#3579a6', 0.28, 1.3),
        row(0.24, 0.15, '#4a96b8', 0.12, 2.1),
        row(0.48, 0.12, '#86c5cf', 0, 3.4),
      ],
      ground: { colour: mood.tone('#3b86ac').top, far: mood.tone('#2f6690', 0.4).top, drawn: 'waves' },
      rows: {
        back: { z: -0.22, on: () => 0.08, far: 0.35, tall: 0.2 },
        middle: { z: -0.1, on: () => 0.05, far: 0.2, tall: 0.3 },
        front: { z: 0.36, on: () => 0.03, far: 0, tall: 0.34 },
        air: { z: -0.4, on: () => 0.72, far: 0.2, tall: 0.24 },
      },
    };
  },
};

const forest: Place = {
  when: 'in a wood, among fir trees',
  make: (making) => {
    const { d, mood } = making;
    const row = (z: number, count: number, low: number, high: number, colour: string, far: number, clear = 0): Layer => {
      const ground: Outline = hills(d, HALF, 0.03, 0.09, 1.4);
      const cards: Card[] = [{ shapes: [ground], tone: mood.tone(colour, far, { high: 0.2 }), lift: 0.012 }];
      for (let n = 0; n < count; n++) {
        const x = -0.86 + (1.72 * (n + between(d, 0.2, 0.8))) / count;
        if (Math.abs(x) >= clear) cards.push({ shapes: [fir(d, x, between(d, low, high))], tone: mood.tone(colour, far + 0.04 * (n % 2), { high: 0.4 }), lift: n % 2 ? 0.02 : 0, part: `tree${n}`, move: { how: 'rock', far: 0.008, takes: 4 + (n % 3), about: [x, 0], after: n } });
      }
      return sheet(z, cards);
    };
    return {
      layers: [
        heaven(making, { clouds: 1, more: [{ shapes: [hills(d, HALF * 0.98, 0.34, 0.62, 1.5)], tone: mood.tone('#4f6b5c', 0.85, { high: 0.5 }), lift: 0.05 }] }),
        row(-0.44, 13, 0.42, 0.7, '#2f5a48', 0.62),
        row(-0.26, 9, 0.45, 0.8, '#28533f', 0.36, 0.16),
        row(0.06, 8, 0.4, 0.72, '#1f4a38', 0.14, 0.48),
        row(0.47, 6, 0.28, 0.48, '#163a30', 0, 0.64),
      ],
      ground: { colour: mood.tone('#5d7f4c').top, far: mood.tone('#5d7f4c', 0.6).top, drawn: 'grass' },
      rows: {
        back: { z: -0.34, on: () => 0.07, far: 0.45, tall: 0.22 },
        middle: { z: -0.08, on: () => 0, far: 0.12, tall: 0.3 },
        front: { z: 0.27, on: () => 0, far: 0, tall: 0.36 },
        air: { z: -0.4, on: () => 0.8, far: 0.2, tall: 0.24 },
      },
    };
  },
};

export const NATURE: Record<string, Place> = { sea, forest };
