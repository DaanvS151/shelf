/** The time of day and the weather in a scene, and what these do to every colour in it. */
import { blend, shift } from './colour';
import type { Dice } from './draw';
import type { Tone } from './paper';
import type { Falls, Scene } from './scene';

export const TIMES = ['dawn', 'day', 'dusk', 'night'] as const;
export type Time = (typeof TIMES)[number];
export const WEATHERS = ['clear', 'cloudy', 'rain', 'snow', 'fog', 'wind', 'storm'] as const;
export type Weather = (typeof WEATHERS)[number];

interface Look {
  top: string;
  low: string;
  /** What everything far away fades into. */
  haze: string;
  /** What lies over every colour, and how thickly. */
  over: string;
  much: number;
  sun: string;
  light: Scene['light'];
}

const LOOKS: Record<Time, Look[]> = {
  dawn: [
    { top: '#7fa9c9', low: '#ffd8bd', haze: '#f6cfbe', over: '#ffcdb0', much: 0.1, sun: '#fff0cf', light: { dark: 0.2, key: '#ffe3c8', much: 3.5, sky: '#d3def0', floor: '#a08a84', soft: 1.2, behind: '#4a4358' } },
    { top: '#b9a3c9', low: '#ffe3c0', haze: '#f3d0c8', over: '#f7c9c4', much: 0.1, sun: '#fff3d6', light: { dark: 0.2, key: '#ffe6d2', much: 3.5, sky: '#e0d6ee', floor: '#a08a90', soft: 1.2, behind: '#4b3d56' } },
  ],
  day: [
    { top: '#3f9bd2', low: '#d9f1ee', haze: '#b9dfe6', over: '#fff4d8', much: 0.04, sun: '#ffe7a0', light: { dark: 0, key: '#fff6e6', much: 3.7, sky: '#cfe4f7', floor: '#a08f74', soft: 1.25, behind: '#2f4a58' } },
    { top: '#58b3c4', low: '#fbf0cc', haze: '#d3e4cf', over: '#fff0cf', much: 0.05, sun: '#ffe7a0', light: { dark: 0, key: '#fff3dc', much: 3.7, sky: '#d6e8ea', floor: '#a08f74', soft: 1.25, behind: '#31494a' } },
  ],
  dusk: [
    { top: '#ef9a62', low: '#fde1ac', haze: '#eeb48e', over: '#d9784f', much: 0.16, sun: '#fff2c8', light: { dark: 0.4, key: '#ffdcae', much: 3.5, sky: '#ffd9c0', floor: '#8a7a70', soft: 1.1, behind: '#4a2a34' } },
    { top: '#6a5a97', low: '#f4a98c', haze: '#c98a96', over: '#8a4f7c', much: 0.18, sun: '#ffe2b8', light: { dark: 0.55, key: '#ffd0ad', much: 3.3, sky: '#d8bfe0', floor: '#75607a', soft: 1.1, behind: '#3a2a55' } },
    { top: '#c8566a', low: '#fbc391', haze: '#e39a88', over: '#a8435c', much: 0.16, sun: '#fff0c4', light: { dark: 0.45, key: '#ffd3a8', much: 3.3, sky: '#f6cdc8', floor: '#83686c', soft: 1.1, behind: '#4a2638' } },
  ],
  night: [
    { top: '#141c4a', low: '#7f86c8', haze: '#6a75bd', over: '#1b2356', much: 0.5, sun: '#fff3cf', light: { dark: 1, key: '#c6cfff', much: 2.1, sky: '#8e9be0', floor: '#3a4a86', soft: 1.5, behind: '#141530' } },
    { top: '#0f2f4a', low: '#5fa7ad', haze: '#4d96a4', over: '#10344a', much: 0.5, sun: '#f6f6d8', light: { dark: 1, key: '#bfe0f0', much: 2.1, sky: '#80b4c4', floor: '#2f5a6a', soft: 1.5, behind: '#0d1f2a' } },
    { top: '#2a1a4c', low: '#b0719f', haze: '#8a63ac', over: '#2c1b4a', much: 0.5, sun: '#ffeccc', light: { dark: 1, key: '#dcc8ff', much: 2.1, sky: '#a88fd6', floor: '#54407a', soft: 1.5, behind: '#1b1129' } },
  ],
};

/** With snow the light is another one: pink at the edge of the sky, and blue in every shadow. */
const WINTER: Partial<Record<Time, Look>> = {
  dawn: { top: '#7d9cc9', low: '#ffd9cf', haze: '#d9cfe0', over: '#cfc3e0', much: 0.1, sun: '#fff1d6', light: { dark: 0.25, key: '#ffe4d6', much: 3.3, sky: '#bfcdf2', floor: '#8b93b8', soft: 1.35, behind: '#36405f' } },
  day: { top: '#6fa9d4', low: '#edf4f6', haze: '#c9dcea', over: '#dfeaf6', much: 0.05, sun: '#fff0bd', light: { dark: 0, key: '#fff7ea', much: 3.5, sky: '#c3d8f6', floor: '#93a2bd', soft: 1.35, behind: '#2f4a5e' } },
  dusk: { top: '#4f5f9c', low: '#f6b7a6', haze: '#a9a3c8', over: '#6a6aa8', much: 0.16, sun: '#ffe3c0', light: { dark: 0.6, key: '#ffcfb4', much: 2.9, sky: '#9fb0ea', floor: '#6d78ad', soft: 1.35, behind: '#262c50' } },
};

export interface Mood extends Look {
  time: Time;
  weather: Weather;
  /** 0 by day, 1 at night: lamps burn from a half. */
  dark: number;
  falls?: Falls;
  /**
   * A colour as it looks in this light. `far`: 0 for what stands in front, 1 for what is on the horizon.
   * Give the colour the thing has in daylight.
   */
  tone: (colour: string, far?: number, more?: Partial<Tone>) => Tone;
  /** The same for what came in from elsewhere, like people: snow doesn't lie on that. */
  bare: (colour: string, far?: number, more?: Partial<Tone>, over?: number) => Tone;
}

/** @param inside under a roof: the weather stays out, and it is never quite dark */
export function moodOf(d: Dice, time: Time, weather: Weather = 'clear', inside = false): Mood {
  const looks = LOOKS[time];
  let look = looks[Math.floor(d() * looks.length)];
  const snowy = weather === 'snow' && !inside && WINTER[time];
  if (snowy) look = snowy;
  const grey = snowy ? 0 : { cloudy: 0.35, rain: 0.6, storm: 0.7, fog: 0.55, snow: 0.45, wind: 0.15, clear: 0 }[weather];
  if (grey && !inside) {
    const cold = time === 'night' ? '#2b3550' : weather === 'storm' ? '#4c5a68' : '#9fb0b8';
    const wash = (c: string, t = grey) => blend(c, cold, t);
    const pale = weather === 'fog' || weather === 'snow' ? 0.06 : 0;
    look = { ...look, top: shift(wash(look.top), pale), low: shift(wash(look.low, grey * 0.7), pale), haze: shift(wash(look.haze, grey * 0.8), pale), light: { ...look.light, much: look.light.much * (1 - grey * 0.35), soft: look.light.soft * (1 + grey * 0.25), dark: Math.max(look.light.dark, weather === 'storm' ? 0.6 : 0) } };
  }
  if (inside) look = { ...look, much: look.much * 0.45, light: { ...look.light, much: look.light.much * 0.95, key: blend(look.light.key, '#ffd9a4', 0.45), sky: blend(look.light.sky, '#ffe2c4', 0.4), floor: blend(look.light.floor, '#a07a58', 0.4), dark: Math.max(0.3, look.light.dark) } };
  const thick = weather === 'fog' ? 1.5 : 1;
  const falls = inside ? undefined : ({ rain: 'rain', storm: 'rain', snow: 'snow', wind: 'leaves' } as Partial<Record<Weather, Falls>>)[weather];
  const bare: Mood['bare'] = (colour, far = 0, more = {}, over = 0.3) => {
    const seen = blend(blend(colour, look.over, look.much * (over + (1 - over) * Math.min(1, far * 2))), look.haze, Math.min(0.92, far * 0.78 * thick));
    return { top: seen, low: blend(seen, look.haze, 0.12 + 0.3 * Math.min(1, far * thick)), high: 0.35, ...more };
  };
  const snowed = weather === 'snow' && !inside && blend('#f6f9fc', look.over, look.much * 0.7);
  return {
    ...look,
    time,
    weather,
    dark: look.light.dark,
    falls,
    bare,
    tone: (colour, far, more) => {
      const dry = bare(colour, far, more, 0.5);
      return snowed && !dry.glow ? { ...dry, low: blend(dry.top, snowed, 0.35), top: blend(dry.top, snowed, 0.62), high: dry.high! * 0.45 } : dry;
    },
  };
}
