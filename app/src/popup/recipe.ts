/** What a librarian writes down for a pop-up: words only. What it looks like is up to the scissors (compose.ts). */
import { TIMES, WEATHERS, type Time, type Weather } from './mood';

export const SIDES = ['left', 'middle', 'right'] as const;
export type Side = (typeof SIDES)[number];
export const COLOURS = ['red', 'orange', 'gold', 'yellow', 'green', 'teal', 'blue', 'purple', 'pink', 'brown', 'black', 'grey', 'white'] as const;
export type Colour = (typeof COLOURS)[number];
/** What a face can show. */
export const FEELS = ['glad', 'sad', 'afraid', 'angry', 'asleep', 'stern', 'amazed', 'laughing', 'shouting', 'crying'] as const;
export const SKINS = ['light', 'brown', 'dark'] as const;

export interface Thing {
  what: string;
  at?: Side;
  colour?: Colour;
  /** Further off, and so smaller. */
  far?: boolean;
  /** Much larger than such a thing is: a giant spider, the fish of a lifetime. */
  large?: boolean;
}
export interface Someone extends Thing {
  /** Of two who are together, what the second wears: written as "red, yellow". */
  second?: Colour;
  skin?: (typeof SKINS)[number];
  /** The name: whoever has it looks the same on every page. */
  who?: string;
  /** What they are doing: one of the poses (figure/pose.ts). */
  does?: string;
  /** What their face says, if that isn't what goes with the pose. */
  feels?: (typeof FEELS)[number];
  /** Which way they look, if not to the middle: two who ride along together both look the same way. */
  faces?: 'left' | 'right';
  /** What is in their hands. */
  holds?: string;
  /** Hair, beard, hat, clothes: whatever they are known by. */
  looks?: string[];
}
export interface Opening {
  place: string;
  time?: Time;
  weather?: Weather;
  things?: Thing[];
  people?: Someone[];
  /** What is told under it. */
  say: string;
  /** Put together by eye, before the things knew how large they really are: that arrangement stays as it was. */
  byEye?: boolean;
}
/** A whole pop-up book: three openings, as a rule. */
export interface Recipe {
  openings: Opening[];
}

const FEWEST = 2;
const MOST = { openings: 3, things: 4, people: 3, looks: 5 };
const text = (what: unknown) => (typeof what === 'string' ? what.replace(/\s+/g, ' ').trim() : '');
const list = (what: unknown) => (Array.isArray(what) ? (what as unknown[]) : []).filter((one): one is Record<string, unknown> => typeof one === 'object' && one !== null);
const one = <T extends string>(of: readonly T[], what: unknown): T | undefined => of.find((name) => name === text(what).toLowerCase());

/**
 * A recipe as somebody wrote it down, with what isn't right left out. Nothing at all when there is too little left to
 * make a book of; without openings when they say that they don't know it.
 */
export function recipeIn(told: unknown, isPlace: (name: string) => boolean): Recipe | undefined {
  const { openings } = (told ?? {}) as { openings?: unknown };
  if (!Array.isArray(openings)) return undefined;
  if (!openings.length) return { openings: [] };
  const things = (what: unknown, most: number) =>
    list(what)
      .filter((t) => text(t.what))
      .slice(0, most)
      .map((t) => ({ told: t, thing: { what: text(t.what), at: one(SIDES, t.at), colour: one(COLOURS, t.colour), far: t.far === true || undefined, large: t.large === true || undefined } }));
  const people = (what: unknown): Someone[] =>
    things(what, MOST.people).map(({ told: t, thing }) => ({
      ...thing, colour: one(COLOURS, text(t.colour).split(',')[0]), second: one(COLOURS, text(t.colour).split(',')[1]), skin: one(SKINS, t.skin), feels: one(FEELS, t.feels), faces: one(['left', 'right'] as const, t.faces), who: text(t.who) || undefined, does: text(t.does).toLowerCase() || undefined, holds: text(t.holds).toLowerCase() || undefined,
      looks: (Array.isArray(t.looks) ? (t.looks as unknown[]) : []).map((l) => text(l).toLowerCase()).filter(Boolean).slice(0, MOST.looks),
    }));
  const good = list(openings).flatMap((o): Opening[] => {
    const [place, say] = [text(o.place).toLowerCase(), text(o.say)];
    if (!isPlace(place) || say.length < 20) return [];
    return [{ place, say, ...(o.byEye === true && { byEye: true }), time: one(TIMES, o.time), weather: one(WEATHERS, o.weather), things: things(o.things, MOST.things).map((t) => t.thing), people: people(o.people) }];
  });
  return good.length < FEWEST ? undefined : { openings: good.slice(0, MOST.openings) };
}
