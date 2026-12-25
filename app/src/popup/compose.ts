/** From a recipe to paper: the place, and in it whoever and whatever the story needs. */
import { blend, lightOf, shift } from './colour';
import type { Outline, Ring } from './cut';
import { dice, type Dice } from './draw';
import { figureOf, HELD, KINDS, PAINT, PAPER, SHOW, TOGETHER, type Carried } from './figure/figure';
import { TOGETHER_ALSO } from './figure/kinds';
import { POSES } from './figure/pose';
import { moodOf, type Mood } from './mood';
import kit from './kit.json';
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
  /** Sheets of coloured paper, from the back to the front. With a * it takes the colour that is asked for. */
  art?: [colour: string, shapes: Sheets][];
  /** Or, for a drawing in one colour: that, and the paper behind it. */
  front: Sheets;
  back: Sheets;
}
export const THINGS = kit as unknown as Record<string, Cutting>;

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
  'english farm': ['barn'],
  'castle hall': ['fireplace'],
  'greek house': ['couch'],
  camp: ['watchtower'],
  bridge: ['bridge'],
};
/** Where the water lies behind whoever stands in front, and where it lies behind the quay as well. */
const SHORES = new Set(['river', 'coast', 'island', 'sea', 'open sea']);
/** Where everybody stands or floats in front, with the water behind. */
const SEAS = new Set(['sea', 'open sea', 'ship’s deck']);
const QUAYS = new Set(['harbour', 'canal', 'venice', 'bridge']);
/** What nobody has in a room. */
const OUTDOORS = new Set(['castle', 'palace', 'tower', 'church', 'haunted house', 'old town', 'village', 'city', 'hospital', 'school', 'factory', 'windmill', 'lighthouse', 'watchtower', 'clock tower', 'house', 'hut', 'barn', 'wood cabin', 'shop', 'circus tent', 'greek temple', 'colosseum', 'pyramid', 'aztec temple', 'pagoda', 'mosque', 'russian cathedral', 'eiffel tower', 'tower bridge', 'ferris wheel', 'mountain', 'volcano', 'igloo', 'bridge', 'waterfall', 'stagecoach', 'open carriage', 'horse and cart', 'haystack', 'swimming pool', 'balcony', 'sun', 'moon', 'crescent moon', 'eclipse', 'pond', 'picket fence', 'board fence', 'cornfield', 'hedge', 'open grave', 'bulldozer', 'hut on chicken legs', 'telephone box', 'traffic light', 'petrol pump', 'fifties car', 'taxi']);
const HEAVENLY = new Set(['sun', 'moon', 'crescent moon', 'eclipse']);
const LARGE = 1.85; // people next to their houses, as in any picture book
/** Whoever it is about has a little light of their own, and at night a little more. */
const seen = (mood: Mood) => 0.1 + 0.3 * mood.dark;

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
/** Everybody the scissors know. */
export const EVERYBODY: Record<string, { also?: string[] }> = { ...Object.fromEntries(TOGETHER.map((name) => [name, { also: TOGETHER_ALSO[name] }])), ...KINDS };
export const personOf = (word: string) => find(EVERYBODY, word);

const HOME: Record<Side, number> = { left: -0.5, middle: 0, right: 0.5 };

/** Where the place itself has something that stands next to this row or just before it: nobody can stand there. */
const standing = (layers: Layer[], row: Row): [number, number][] =>
  layers.filter((l) => l.z > row.z - 0.05 && l.z < Math.min(row.z + 0.2, 0.2)).flatMap((l) => l.cards.flatMap((c) => c.shapes.map(({ ring }): [number, number, number] => [Math.min(...ring.map(([x]) => x)), Math.max(...ring.map(([x]) => x)), Math.max(...ring.map(([, y]) => y))])))
    .filter(([a, b, high]) => high > 0.13 && b - a < 0.7).sort((a, b) => a[0] - b[0])
    .reduce<[number, number][]>((all, [a, b]) => { const last = all.at(-1); if (last && a <= last[1]) last[1] = Math.max(last[1], b); else all.push([a, b]); return all; }, []);

/** Whoever or whatever has been put down: where, how high, and how bad it is when one doesn't see it (somebody: 1). */
interface Put {
  row: Row;
  at: [number, number];
  high: number;
  worth: number;
}
const LOOK = Math.tan(0.38); // from how high one looks down on the book: what stands further back comes out above what is in front
/** How much of this one goes behind the other, or of the other behind this one. */
function hides(a: Put, b: Put): number {
  const wide = Math.min(a.at[1], b.at[1]) - Math.max(a.at[0], b.at[0]);
  if (wide <= 0) return 0;
  if (a.row === b.row) return wide;
  const [front, back] = a.row.z > b.row.z ? [a, b] : [b, a];
  const foot = (p: Put) => p.row.on((p.at[0] + p.at[1]) / 2);
  const over = foot(front) + front.high - foot(back) - (front.row.z - back.row.z) * LOOK;
  return wide * back.worth * Math.min(1, Math.max(0, over / back.high));
}
/** Where in this row there is room for it: as near as can be to where it was wanted, or else where it hides least. */
function spot(row: Row, want: number, wide: number, high: number, worth: number, others: Put[]): { x: number; covers: number } {
  const most = Math.max(0, 0.86 - wide / 2);
  const from = Math.max(-most, Math.min(most, want));
  // People keep to their own side: those who talk look at each other.
  const stays = worth === 1 ? 0.22 : 0.07;
  const covers = (x: number) => {
    const at: [number, number] = [x - wide / 2, x + wide / 2];
    const own = (row.taken ?? []).reduce((sum, [a, b]) => sum + Math.max(0, Math.min(b, at[1]) - Math.max(a, at[0])), 0);
    return others.reduce((sum, p) => sum + hides({ row, at, high, worth }, p), own) + Math.abs(x - from) * stays;
  };
  let best = { x: from, covers: covers(from) };
  for (let off = 0.02; off < 1.8 && best.covers > off * stays; off += 0.02)
    for (const x of [from + off, from - off]) if (Math.abs(x) <= most && covers(x) < best.covers - 0.001) best = { x, covers: covers(x) };
  return best;
}

/** How large somebody is who is further off. */
const AWAY = 0.66;

export function compose(opening: Opening, seed: string): Scene {
  const d = dice(seed + opening.place);
  const there = PLACES[opening.place] ?? PLACES.forest;
  const mood = moodOf(d, opening.time ?? 'day', opening.weather, there.inside);
  // Whoever sits in a boat or on a raft, or swims, has water under them, and no deck or grass.
  const afloat = (p: Someone) => personOf(p.what) === 'two in a boat' || (['boat', 'sea'].includes(POSES[p.does ?? '']?.seat ?? '') || POSES[p.does ?? '']?.by === 'raft') && personOf(p.what)! in KINDS;
  const setting = there.make({ d, mood, peopled: !!opening.people?.some((p) => personOf(p.what) && !afloat(p)), abed: !!opening.people?.some((p) => ['bed', 'bedside'].includes(POSES[p.does ?? '']?.seat ?? '')) });
  const rows = { ...setting.rows, middle: { ...setting.rows.middle, taken: [...(setting.rows.middle.taken ?? []), ...standing(setting.layers, setting.rows.middle)] } };
  const cards = new Map<Row, Card[]>();
  // Whoever asks for a sun or a moon gets that one, and not the one of the sky as well.
  if (!there.inside && opening.things?.some((t) => HEAVENLY.has(thingOf(t.what) ?? ''))) setting.layers = setting.layers.map((l) => ({ ...l, cards: l.cards.filter((c) => c.part !== 'sun') }));
  // What hangs in the sky keeps clear of the sun and the moon.
  const sun = setting.layers.flatMap((l) => l.cards).find((c) => c.part === 'sun')?.shine;
  if (sun && rows.air) rows.air = { ...rows.air, taken: [...(rows.air.taken ?? []), [sun.at[0] - sun.wide / 7, sun.at[0] + sun.wide / 7]] };
  // What burns among the things lights whoever stands beside it.
  let lamp: Scene['fire'];
  let count = 0;
  const near: Put[] = [];
  /** In the first of these rows where it hides nobody. */
  const put = (where: Row[], side: Side | undefined, { wide, high, worth }: { wide: number; high: number; worth: number }, make: (x: number, y: number, lift: number) => Card[], beside = 0) => {
    const want = HOME[side ?? SIDES[(count * 2 + 1) % 3]];
    const at = (want || (d() < 0.5 ? -beside : beside)) + (d() - 0.5) * 0.08;
    const [{ row, x }] = where.map((row, n) => ({ row, ...spot(row, at, wide, high, worth, near), n })).sort((a, b) => (Math.abs(a.covers - b.covers) < 0.01 ? a.n - b.n : a.covers - b.covers));
    near.push({ row, at: [x - wide / 2 - 0.01, x + wide / 2 + 0.01], high, worth });
    const all = cards.get(row) ?? [];
    cards.set(row, [...all, ...make(x, row.on(x), 0.012 + (all.length % 5) * 0.004)]);
    count++;
  };

  // A second bed in the bedroom looks silly. But something has to be left to tap.
  const things = (opening.things ?? []).map((t) => ({ ...t, name: thingOf(t.what)! })).filter((t) => t.name && !(there.inside && OUTDOORS.has(t.name)));
  const asked = things.filter((t) => !HAS[opening.place]?.includes(t.name));
  const small = opening.place === 'table' || opening.place === 'idea'; // there everything lies in front of you
  const rowOf = (t: Cutting) => t.where === 'air' && rows.air ? rows.air : (t.where === 'far' || t.high >= 2.4 || (t.where === 'water' && QUAYS.has(opening.place) && t.high >= 0.8)) && rows.back ? rows.back : (t.high >= 1.1 && !small) || (t.where === 'water' && SHORES.has(opening.place)) ? rows.middle : rows.front;
  // Behind the rail of a ship there is only water.
  const railed = opening.place === 'ship’s deck' || (opening.place === 'sea' && !!opening.people?.some((p) => personOf(p.what) && !afloat(p)));
  const lay = ({ at, colour, name, far }: (typeof things)[number]) => {
    const t = THINGS[name];
    const row = far && rowOf(t) === rows.front ? rows.middle : rowOf(t);
    // Small things are shown a little larger than they are, so that one sees them, and a tower doesn't stick out of the book.
    const high = (far ? AWAY : 1) * Math.min(row === rows.back ? 0.66 : 0.74, Math.max(row === rows.air ? 0.14 : small ? 0.2 : 0.12, t.high * row.tall), ((t.high < 0.6 || small ? 0.46 : 0.95) * 1000) / t.wide);
    put(row === rows.front && !small && !railed ? [rows.front, rows.middle] : [row], at, { wide: (t.wide / 1000) * high, high, worth: row === rows.front ? 0.5 : 0.35 }, (x, y, lift) => {
      const much = t.lit && row !== rows.back && row !== rows.air && t.high < 2.4 && mood.dark > 0.3 ? Math.min(2, 1 + high * 1.8) : 0;
      if (much > (lamp?.much ?? 0)) lamp = { at: [x, y + high * 0.62, row.z + 0.26], colour: '#ffb066', much };
      return thingCards(name, t, colour, x, y, high, lift, row, mood, d, count);
    });
  };
  // First what is large, then the people in front of it, and what is small finds a place beside them.
  const all = asked.length ? asked : things;
  const later = (t: (typeof things)[number]) => !small && !t.far && rowOf(THINGS[t.name]) === rows.front;
  all.filter((t) => !later(t)).forEach(lay);
  const met = new Map<string, number>();
  for (const asked of opening.people ?? []) {
    const who = personOf(asked.what);
    if (!who) continue;
    // Nobody walks on the open sea: whoever isn't in or on the water already gets a boat.
    const p = opening.place === 'open sea' && !afloat(asked) && who in KINDS && who !== 'mermaid' ? { ...asked, does: 'in a boat' } : asked;
    const where = opening.place === 'table' || (afloat(p) && !SEAS.has(opening.place) && SHORES.has(opening.place)) ? [rows.middle] : afloat(p) && rows.back && QUAYS.has(opening.place) ? [rows.back] : SEAS.has(opening.place) ? [rows.front] : p.far ? [rows.middle] : [rows.front, rows.middle];
    // Without a name the second man in a scene is another man than the first.
    const nth = met.get(who) ?? 0;
    met.set(who, nth + 1);
    const book = seed.replace(/\d$/, '');
    const f = figureOf(who, p, dice(`${book}/${p.who?.toLowerCase() ?? `${who}${nth}`}`), dice(`${seed}/${count}`), carriedOf(p.holds, d));
    const size = (p.far ? AWAY : 1) * Math.min((rows.front.tall * LARGE * f.high) / 600, 0.7 / f.top, 0.92 / f.wide);
    put(where, p.at, { wide: f.wide * size, high: f.top * size, worth: 1 }, (x, y, lift) => {
      const flip = x > 0.05;
      if (/candle|lantern|torch|lamp/.test(p.holds ?? '') && mood.dark > 0.3 && !lamp) lamp = { at: [x + (flip ? -1 : 1) * 0.1, y + f.top * size * 0.6, rows.front.z + 0.24], colour: '#ffb066', much: 1.1 };
      const from = x - (flip ? -1 : 1) * (f.left + f.wide / 2) * size;
      const at = (ring: Ring): Ring => ring.map(([a, b]) => [from + (flip ? -a : a) * size, y + b * size] as const);
      return f.leaves.map(({ colour, shapes }, k) => ({
        shapes: shapes.map(({ ring, holes }) => ({ ring: at(ring), holes: holes?.map(at) })), tone: { ...mood.bare(colour, rows.front.far), high: rows.front.tall * 0.4, glow: seen(mood) }, lift: lift + k * Math.min(0.0026, (TOGETHER.includes(who) ? 0.11 : 0.05) / f.leaves.length), thick: 0.003, part: `${who}${count}`, move: { how: 'rock', far: 0.012, takes: 4.5 + (count % 3), about: [x, y], after: count * 1.7 },
      }));
    }, 0.1);
  }
  all.filter(later).forEach(lay);

  // Tall ones further back lean the way the sky leans, or they would come through it when the book shuts.
  const tall = (cards: Card[]) => cards.some((c) => c.shapes.some(({ ring }) => ring.some(([, y]) => y > 0.42)));
  const layers: Layer[] = setting.layers.map((l) => (l.way === 1 && l.z < 0.05 && tall(l.cards) ? sheet(l.z, l.cards, 81, -1) : l));
  for (const [row, all] of cards) layers.push(row.z < 0.05 ? sheet(row.z, all, 81, -1) : sheet(row.z, all, 77));
  layers.sort((a, b) => a.z - b.z);
  const light = { ...mood.light, ...setting.light };
  const white = opening.weather === 'snow' && !there.inside && setting.ground.drawn !== 'waves';
  const ground = white ? { colour: mood.bare('#eef3f8').top, far: mood.bare('#e2eaf2', 0.3).top, drawn: setting.ground.drawn === 'path' ? ('path' as const) : ('snow' as const) } : setting.ground;
  return { layers, ground, light, falls: setting.falls ?? mood.falls, fire: setting.fire ?? lamp };
}

/** Something they carry that isn't among what hands know how to hold: small, with the arms round it. */
function carriedOf(holds: string | undefined, d: Dice): Carried | undefined {
  const name = holds && !(holds in HELD) ? thingOf(holds) : undefined;
  if (!name) return undefined;
  const t = THINGS[name];
  const high = Math.min(Math.max(80, Math.min(230, t.high * 600)), 200_000 / t.wide);
  const front = PAINT[t.colour ?? SHOW[Math.floor(d() * SHOW.length)]];
  const cut = (sheets: Sheets, of: string) => place(sheets, 40, 30, high / 1000, false).map(({ ring, holes }) => ({ of: of as `#${string}`, ring: ring.map(([x, y]) => [x, 60 - y] as const), holes: holes?.map((h) => h.map(([x, y]) => [x, 60 - y] as const)) }));
  if (t.art) return t.art.flatMap(([c, shapes]) => cut(shapes, c.replace('*', '')));
  return [...cut(t.back, lightOf(front) < 0.72 ? '#efe0bf' : blend(front, '#4a4038', 0.62)), ...cut(t.front, front)];
}

function thingCards(name: string, t: Cutting, colour: Colour | undefined, x: number, y: number, high: number, lift: number, row: Row, mood: Mood, d: Dice, n: number): Card[] {
  const flip = x > 0.05;
  const front = PAINT[colour ?? t.colour ?? SHOW[Math.floor(d() * SHOW.length)]];
  const dark = lightOf(front) < 0.72;
  const behind = dark ? PAPER : blend(front, '#4a4038', 0.62);
  const burns = t.lit && mood.dark > 0.3;
  const part = `${name}${n}`;
  const move: Card['move'] = t.where === 'air' ? { how: 'bob', far: 0.018, takes: 5 + (n % 3), after: n } : t.where === 'water' ? { how: 'rock', far: 0.045, takes: 5, about: [x, y + high * 0.1], after: n } : undefined;
  if (t.art) {
    const main = t.art.find(([c]) => c[0] === '*')?.[0].slice(1);
    const asked = colour && main && PAINT[colour];
    return t.art.map(([c, shapes], k): Card => {
      const plain = c.replace('*', '');
      // Another colour keeps the lights and the darks of the drawing.
      const own = asked && c[0] === '*' ? blend(plain, shift(asked, (lightOf(plain) - lightOf(main)) * 0.9), 0.82) : shift(plain, 0, 0.88);
      const lamp = burns && !(asked && c[0] === '*') && lightOf(plain) > 0.78;
      return {
        shapes: place(shapes, x, y, high / 1000, flip), lift: lift + k * 0.0032, thick: 0.004, part, move,
        tone: lamp ? { top: blend(own, '#ffd88a', 0.6), glow: 1.1 } : { ...mood.bare(own, row.far), high: high * 0.6, glow: seen(mood) },
      };
    }).map((card, k) => (burns && !k ? { ...card, shine: { at: [x, y + high * 0.55] as [number, number], wide: Math.max(0.5, high * 1.5), much: high > 0.3 ? 0.16 : 0.4, colour: '#ffc873' } } : card));
  }
  return [
    { shapes: place(t.back, x, y, high / 1000, flip), tone: burns ? { top: '#ffd88a', glow: 1.1 } : { ...mood.bare(behind, row.far), high: high * 0.6, glow: seen(mood) }, lift, part, move, ...(burns && { shine: { at: [x, y + high * 0.55] as [number, number], wide: Math.max(0.5, high * 1.5), much: 0.4, colour: '#ffc873' } }) },
    { shapes: place(t.front, x, y, high / 1000, flip), tone: { ...mood.bare(front, row.far), high: high * 0.6, glow: seen(mood) }, lift: lift + 0.017, part, move },
  ];
}
