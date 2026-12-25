/** What a librarian writes down for a pop-up: words only. What it looks like is up to the scissors (compose.ts). */
import type { Time, Weather } from './mood';

export const SIDES = ['left', 'middle', 'right'] as const;
export type Side = (typeof SIDES)[number];
export const COLOURS = ['red', 'orange', 'gold', 'yellow', 'green', 'teal', 'blue', 'purple', 'pink', 'brown', 'black', 'grey', 'white'] as const;
export type Colour = (typeof COLOURS)[number];

export interface Thing {
  what: string;
  at?: Side;
  colour?: Colour;
}
export interface Someone extends Thing {
  skin?: 'light' | 'brown' | 'dark';
}
export interface Opening {
  place: string;
  time?: Time;
  weather?: Weather;
  things?: Thing[];
  people?: Someone[];
  /** What is told under it. */
  say: string;
}
/** A whole pop-up book: three openings, as a rule. */
export interface Recipe {
  openings: Opening[];
}
