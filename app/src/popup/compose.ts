/** From a recipe to paper: the place, and in it whoever and whatever the story needs. */
import { blend, lightOf } from './colour';
import type { Outline, Ring } from './cut';
import { dice, type Dice } from './draw';
import { moodOf, type Mood } from './mood';
import kit from './kit.json';
import people from './people.json';
import { PLACES } from './places';
import { sheet } from './places/common';
import { SIDES, type Colour, type Opening, type Side, type Someone } from './recipe';
import type { Card, Layer, Row, Scene } from './scene';

type Sheets = number[][][]; // of each shape: its outline and then its holes, as x y x y, 1000 for its height
interface Cutting {
  /** Next to a grown-up. */
  high: number;
  wide: number;
  also?: string[];
  /** Where it belongs, if not on the ground. */
  where?: 'air' | 'water' | 'far';
  /** It gives light. */
  lit?: boolean;
  /** Without anybody saying so it has this colour. */
  colour?: Colour;
  front: Sheets;
  back: Sheets;
}
interface Person {
  high: number;
  wide: number;
  also?: string[];
  colour?: Colour;
  skin?: Someone['skin'];
  /** From the back to the front, each with the paper it is cut from. */
  sheets: { of: 'back' | 'main' | 'second' | 'skin' | 'hair' | 'dark' | 'light'; shapes: Sheets }[];
}
export const THINGS = kit as unknown as Record<string, Cutting>;
export const PEOPLE = people as unknown as Record<string, Person>;

const PAINT: Record<Colour, string> = {
  red: '#a8322d', orange: '#cf6a2a', gold: '#c8922e', yellow: '#dfae3d', green: '#3f6b43', teal: '#2c6f73', blue: '#2f5489', purple: '#64417f', pink: '#c9718a', brown: '#6d432b', black: '#262631', grey: '#6d7078', white: '#efe5d2',
};
const SKIN = { light: '#e7bd9a', brown: '#a9714a', dark: '#6b4330' };
const PAPER = '#f6e8cb';
/** What a place has of its own already. */
const HAS: Record<string, string[]> = {
  bedroom: ['bed'],
  parlour: ['fireplace', 'armchair'],
  library: ['bookshelf', 'globe'],
  inn: ['fireplace'],
  stage: ['stage curtain'],
  theatre: ['stage curtain'],
  station: ['steam train'],
  'old street': ['street lamp'],
  castle: ['castle'],
  circus: ['circus tent', 'ferris wheel'],
  forest: ['pine tree'],
  wood: ['tree'],
  'eastern city': ['pagoda'],
  'city of domes': ['mosque'],
  farm: ['barn'],
  bridge: ['bridge'],
};
/** Where the water lies behind whoever stands in front, and where it lies behind the quay as well. */
const SHORES = new Set(['river', 'coast', 'island', 'sea']);
const QUAYS = new Set(['harbour', 'canal', 'venice', 'bridge']);
const LARGE = 1.35; // people next to their houses, as in any picture book
/** Whoever it is about has a little light of their own, and at night a little more. */
const seen = (mood: Mood) => 0.28 + 0.24 * mood.dark;
const SHOW: Colour[] = ['red', 'blue', 'brown', 'teal', 'purple', 'gold', 'green'];

const place = (sheets: Sheets, x: number, y: number, size: number, flip: boolean): Outline[] =>
  sheets.map(([ring, ...holes]) => {
    const at = (flat: number[]): Ring => Array.from({ length: flat.length / 2 }, (_, n) => [x + (flip ? -1 : 1) * flat[n * 2] * size, y + flat[n * 2 + 1] * size] as const);
    return { ring: at(ring), holes: holes.map(at) };
  });

/** Under its own name or another word for it; a "red fox" is a fox too. */
function find<T extends { also?: string[] }>(all: Record<string, T>, word: string): string | undefined {
  const asked = word.toLowerCase().trim();
  const named = (w: string) => (Object.hasOwn(all, w) ? w : Object.keys(all).find((k) => all[k].also?.includes(w)));
  const words = asked.split(/[\s-]+/);
  return named(asked) ?? named(asked.replace(/s$/, '')) ?? named(words.at(-1)!) ?? named(words.at(-1)!.replace(/s$/, '')) ?? named(words[0]);
}
export const thingOf = (word: string) => find(THINGS, word);
export const personOf = (word: string) => find(PEOPLE, word);

const HOME: Record<Side, number> = { left: -0.5, middle: 0, right: 0.5 };

/** Where in this row there is room for it: as near as can be to where it was wanted, or else where it covers least. */
function spot(row: Row, taken: [number, number][], want: number, wide: number): { x: number; covers: number } {
  const all = [...(row.taken ?? []), ...taken];
  const most = Math.max(0, 0.86 - wide / 2);
  const covers = (x: number) => all.reduce((sum, [a, b]) => sum + Math.max(0, Math.min(b, x + wide / 2) - Math.max(a, x - wide / 2)), 0);
  const from = Math.max(-most, Math.min(most, want));
  let best = { x: from, covers: covers(from) };
  for (let off = 0.02; off < 1.8 && best.covers > 0; off += 0.02)
    for (const x of [want + off, want - off]) if (Math.abs(x) <= most && covers(x) < best.covers - 0.02) best = { x, covers: covers(x) };
  return best;
}

export function compose(opening: Opening, seed: string): Scene {
  const d = dice(seed + opening.place);
  const there = PLACES[opening.place] ?? PLACES.forest;
  const mood = moodOf(d, opening.time ?? 'day', opening.weather, there.inside);
  const setting = there.make({ d, mood, peopled: !!opening.people?.some((p) => personOf(p.what)) });
  const { rows } = setting;
  const taken = new Map<Row, [number, number][]>();
  const cards = new Map<Row, Card[]>();
  // What hangs in the sky keeps clear of the sun and the moon.
  const sun = setting.layers.flatMap((l) => l.cards).find((c) => c.part === 'sun')?.shine;
  if (sun && rows.air) taken.set(rows.air, [[sun.at[0] - sun.wide / 7, sun.at[0] + sun.wide / 7]]);
  let count = 0;
  /** In the first of these rows where it covers nobody. */
  const put = (where: Row[], side: Side | undefined, wide: number, make: (x: number, y: number, lift: number) => Card[], beside = 0) => {
    const want = HOME[side ?? SIDES[(count * 2 + 1) % 3]];
    const at = (want || (d() < 0.5 ? -beside : beside)) + (d() - 0.5) * 0.08;
    const [{ row, x }] = where.map((row, n) => ({ row, ...spot(row, taken.get(row) ?? [], at, wide), n })).sort((a, b) => a.covers - b.covers || a.n - b.n);
    const mine = taken.get(row) ?? [];
    taken.set(row, [...mine, [x - wide / 2 - 0.02, x + wide / 2 + 0.02]]);
    const all = cards.get(row) ?? [];
    cards.set(row, [...all, ...make(x, row.on(x), 0.012 + (all.length % 5) * 0.004)]);
    count++;
  };

  // A second bed in the bedroom looks silly. But something has to be left to tap.
  const things = (opening.things ?? []).map((t) => ({ ...t, name: thingOf(t.what)! })).filter((t) => t.name);
  const asked = things.filter((t) => !HAS[opening.place]?.includes(t.name));
  for (const { at, colour, name } of asked.length ? asked : things) {
    const t = THINGS[name];
    const small = opening.place === 'table' || opening.place === 'idea'; // there everything lies in front of you
    const row = t.where === 'air' && rows.air ? rows.air : (t.where === 'far' || t.high >= 2.4 || (t.where === 'water' && QUAYS.has(opening.place) && t.high >= 0.8)) && rows.back ? rows.back : (t.high >= 1.1 && !small) || (t.where === 'water' && SHORES.has(opening.place)) ? rows.middle : rows.front;
    // Small things are shown large, as a pop-up book does, and a tower doesn't stick out of the book.
    const high = Math.min(row === rows.back ? 0.66 : 0.74, Math.max(row === rows.air ? 0.14 : 0.2, t.high * row.tall), ((t.high < 0.6 || small ? 0.46 : 0.95) * 1000) / t.wide);
    put([row], at, (t.wide / 1000) * high, (x, y, lift) => thingCards(name, t, colour, x, y, high, lift, row, mood, d, count));
  }
  for (const { who, ...p } of (opening.people ?? []).map((p) => ({ ...p, who: personOf(p.what) }))) {
    if (!who) continue;
    const it = PEOPLE[who];
    const high = Math.min(it.high * rows.front.tall * LARGE, 0.66);
    put(opening.place === 'table' ? [rows.middle, rows.front] : opening.place === 'sea' ? [rows.front] : [rows.front, rows.middle], p.at, (it.wide / 1000) * high, (x, y, lift) => personCards(who, it, p, x, y, high, lift, rows.front, mood, d, count), 0.1);
  }

  // Tall ones further back lean the way the sky leans, or they would come through it when the book shuts.
  const tall = (cards: Card[]) => cards.some((c) => c.shapes.some(({ ring }) => ring.some(([, y]) => y > 0.42)));
  const layers: Layer[] = setting.layers.map((l) => (l.way === 1 && l.z < 0.05 && tall(l.cards) ? sheet(l.z, l.cards, 81, -1) : l));
  for (const [row, all] of cards) layers.push(row.z < 0.05 ? sheet(row.z, all, 81, -1) : sheet(row.z, all, 77));
  layers.sort((a, b) => a.z - b.z);
  const light = { ...mood.light, ...setting.light };
  const white = opening.weather === 'snow' && !there.inside && setting.ground.drawn !== 'waves';
  const ground = white ? { colour: mood.bare('#eef3f8').top, far: mood.bare('#e2eaf2', 0.3).top, drawn: setting.ground.drawn === 'path' ? ('path' as const) : ('snow' as const) } : setting.ground;
  return { layers, ground, light, falls: setting.falls ?? mood.falls, fire: setting.fire };
}

function thingCards(name: string, t: Cutting, colour: Colour | undefined, x: number, y: number, high: number, lift: number, row: Row, mood: Mood, d: Dice, n: number): Card[] {
  const flip = x > 0.05;
  const front = PAINT[colour ?? t.colour ?? SHOW[Math.floor(d() * SHOW.length)]];
  const dark = lightOf(front) < 0.72;
  const behind = dark ? PAPER : blend(front, '#4a4038', 0.62);
  const burns = t.lit && mood.dark > 0.3;
  const part = `${name}${n}`;
  const move: Card['move'] = t.where === 'air' ? { how: 'bob', far: 0.018, takes: 5 + (n % 3), after: n } : t.where === 'water' ? { how: 'rock', far: 0.045, takes: 5, about: [x, y + high * 0.1], after: n } : undefined;
  return [
    { shapes: place(t.back, x, y, high / 1000, flip), tone: burns ? { top: '#ffd88a', glow: 1.1 } : { ...mood.bare(behind, row.far), high: high * 0.6, glow: seen(mood) }, lift, part, move, ...(burns && { shine: { at: [x, y + high * 0.55] as [number, number], wide: Math.max(0.5, high * 1.5), much: 0.4, colour: '#ffc873' } }) },
    { shapes: place(t.front, x, y, high / 1000, flip), tone: { ...mood.bare(front, row.far), high: high * 0.6, glow: seen(mood) }, lift: lift + 0.017, part, move },
  ];
}

function personCards(name: string, it: Person, { colour, skin = it.skin }: Omit<Someone, 'what'>, x: number, y: number, high: number, lift: number, row: Row, mood: Mood, d: Dice, n: number): Card[] {
  const main = PAINT[colour ?? it.colour ?? SHOW[Math.floor(d() * SHOW.length)]];
  const papers = { back: PAPER, main, second: blend(main, lightOf(main) > 0.6 ? '#4a4038' : '#f1dfbd', 0.5), skin: SKIN[skin ?? 'light'], hair: skin && skin !== 'light' ? '#1f1a1c' : (['#3b2519', '#5a3520', '#8a5a2c', '#2a2024'][Math.floor(d() * 4)]), dark: '#25232d', light: '#f8efdc' };
  return it.sheets.map(({ of, shapes }, k) => ({
    shapes: place(shapes, x, y, high / 1000, x > 0.05), tone: { ...mood.bare(papers[of], row.far), high: high * 0.4, glow: seen(mood) }, lift: lift + k * 0.0026, thick: 0.003, part: `${name}${n}`, move: { how: 'rock', far: 0.012, takes: 4.5 + (n % 3), about: [x, y], after: n * 1.7 },
  }));
}
